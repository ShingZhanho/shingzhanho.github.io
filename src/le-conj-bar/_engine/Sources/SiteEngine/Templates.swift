import Foundation

indirect enum Node {
    case text(String)
    case string(String, [Argument], Location)
    case include(String, Location)
    case conditional([(Expression, [Node], Location)], [Node], Location)
}
private struct Piece {
    let content: String
    let directive: Bool
    let location: Location
    var command: String { String(content.prefix { !$0.isWhitespace }) }
    var argument: String { String(content.dropFirst(command.count)).trimmingCharacters(in: .whitespacesAndNewlines) }
}

/// Parses every branch, including inactive ones. Delimiters inside quoted
/// expression arguments are data, so a literal containing "}}" is safe.
struct TemplateParser {
    private var pieces: [Piece] = []
    private var cursor = 0
    init(source: String, file: String) throws {
        var index = source.startIndex
        var line = 1
        while index < source.endIndex {
            guard let opening = source.range(of: "{{#", range: index..<source.endIndex) else {
                pieces.append(Piece(content: String(source[index...]), directive: false, location: Location(file: file, line: line)))
                break
            }
            let text = String(source[index..<opening.lowerBound])
            pieces.append(Piece(content: text, directive: false, location: Location(file: file, line: line)))
            line += text.filter { $0 == "\n" }.count
            let location = Location(file: file, line: line)
            var end = opening.upperBound
            var quoted = false
            var escaped = false
            var closing: String.Index?
            while end < source.endIndex {
                let c = source[end]
                if quoted {
                    if escaped { escaped = false }
                    else if c == "\\" { escaped = true }
                    else if c == "\"" { quoted = false }
                } else if c == "\"" { quoted = true }
                else if source[end...].hasPrefix("}}") { closing = end; break }
                end = source.index(after: end)
            }
            guard let closing else { throw location.error("Unterminated template directive") }
            let content = String(source[opening.upperBound..<closing]).trimmingCharacters(in: .whitespacesAndNewlines)
            pieces.append(Piece(content: content, directive: true, location: location))
            let next = source.index(closing, offsetBy: 2)
            line += source[opening.lowerBound..<next].filter { $0 == "\n" }.count
            index = next
        }
    }

    mutating func parse() throws -> [Node] {
        let result = try block(depth: 0)
        guard cursor == pieces.count else { throw pieces[cursor].location.error("Unexpected #\(pieces[cursor].command)") }
        return result
    }
    private mutating func block(depth: Int) throws -> [Node] {
        var nodes: [Node] = []
        while cursor < pieces.count {
            let piece = pieces[cursor]
            if !piece.directive { nodes.append(.text(piece.content)); cursor += 1; continue }
            if ["else", "else-if", "endif"].contains(piece.command) { break }
            cursor += 1
            switch piece.command {
            case "str":
                let key = String(piece.argument.prefix { !$0.isWhitespace })
                do { _ = try splitKey(key) } catch { throw piece.location.error(String(describing: error)) }
                var parser = try ExpressionParser(String(piece.argument.dropFirst(key.count)), at: piece.location)
                nodes.append(.string(key, try parser.namedArguments(), piece.location))
            case "include":
                var parser = try ExpressionParser(piece.argument, at: piece.location)
                guard case .literal(.string(let path)) = try parser.completeExpression() else { throw piece.location.error("#include requires a quoted literal path") }
                nodes.append(.include(path, piece.location))
            case "if":
                guard depth < 64 else { throw piece.location.error("Conditional nesting limit exceeded") }
                var parser = try ExpressionParser(piece.argument, at: piece.location)
                var branches: [(Expression, [Node], Location)] = []
                let first = try parser.completeExpression()
                branches.append((first, try block(depth: depth + 1), piece.location))
                while cursor < pieces.count && pieces[cursor].command == "else-if" {
                    let next = pieces[cursor]; cursor += 1
                    var expressionParser = try ExpressionParser(next.argument, at: next.location)
                    let condition = try expressionParser.completeExpression()
                    branches.append((condition, try block(depth: depth + 1), next.location))
                }
                var fallback: [Node] = []
                if cursor < pieces.count && pieces[cursor].command == "else" {
                    let next = pieces[cursor]; cursor += 1
                    guard next.argument.isEmpty else { throw next.location.error("#else takes no arguments") }
                    fallback = try block(depth: depth + 1)
                }
                guard cursor < pieces.count, pieces[cursor].command == "endif" else { throw piece.location.error("Missing #endif") }
                guard pieces[cursor].argument.isEmpty else { throw pieces[cursor].location.error("#endif takes no arguments") }
                cursor += 1
                nodes.append(.conditional(branches, fallback, piece.location))
            default: throw piece.location.error("Unknown directive #\(piece.command)")
            }
        }
        return nodes
    }
}
