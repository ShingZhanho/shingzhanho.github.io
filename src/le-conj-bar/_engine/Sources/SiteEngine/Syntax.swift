import Foundation

public struct TemplateError: Error, CustomStringConvertible {
    public let description: String
    init(_ message: String) { description = message }
}

struct Location: CustomStringConvertible {
    let file: String
    let line: Int
    var description: String { "\(file):\(line)" }
    func error(_ message: String) -> TemplateError { TemplateError("\(self): \(message)") }
}

enum Value: Equatable {
    case string(String), number(Double), bool(Bool)
    var text: String {
        switch self {
        case .string(let value): return value
        case .number(let value): return value == value.rounded() ? String(format: "%.0f", value) : String(value)
        case .bool(let value): return String(value)
        }
    }
}

indirect enum Expression {
    case literal(Value), variable(String), call(String, [Argument])
}
struct Argument {
    let name: String?
    let expression: Expression
}

enum Token: Equatable {
    case identifier(String), string(String), number(Double), variable(String)
    case leftParen, rightParen, comma, equals
}

/// Tokenizes a small expression language, never Swift or JavaScript source.
struct ExpressionParser {
    let tokens: [Token]
    let location: Location
    var cursor = 0

    init(_ source: String, at location: Location) throws {
        self.location = location
        let chars = Array(source)
        var result: [Token] = []
        var index = 0
        func identifierChar(_ c: Character) -> Bool { c.isASCII && (c.isLetter || c.isNumber || c == "_") }
        while index < chars.count {
            let c = chars[index]
            if c.isWhitespace { index += 1; continue }
            let punctuation: [Character: Token] = ["(": .leftParen, ")": .rightParen, ",": .comma, "=": .equals]
            if let token = punctuation[c] { result.append(token); index += 1; continue }
            if c == "\"" {
                let start = index
                index += 1
                var closed = false
                while index < chars.count {
                    if chars[index] == "\\" { index += 2; continue }
                    if chars[index] == "\"" { index += 1; closed = true; break }
                    index += 1
                }
                guard closed, let data = String(chars[start..<index]).data(using: .utf8),
                      let value = try? JSONDecoder().decode(String.self, from: data) else {
                    throw location.error("Invalid JSON-quoted string")
                }
                result.append(.string(value)); continue
            }
            if c == "$" {
                index += 1
                let start = index
                while index < chars.count && identifierChar(chars[index]) { index += 1 }
                let name = String(chars[start..<index])
                guard validName(name) else { throw location.error("Invalid variable name") }
                result.append(.variable(name)); continue
            }
            if c == "-" || (c.isASCII && c.isNumber) {
                let start = index; index += 1
                while index < chars.count && (chars[index].isASCII && chars[index].isNumber || ".eE+-".contains(chars[index])) { index += 1 }
                let text = String(chars[start..<index])
                guard text.range(of: #"^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$"#, options: .regularExpression) != nil,
                      let number = Double(text), number.isFinite else { throw location.error("Invalid number '\(text)'") }
                result.append(.number(number)); continue
            }
            if identifierChar(c) && !c.isNumber {
                let start = index; index += 1
                while index < chars.count && identifierChar(chars[index]) { index += 1 }
                result.append(.identifier(String(chars[start..<index]))); continue
            }
            throw location.error("Unexpected character '\(c)' in expression")
        }
        tokens = result
    }

    mutating func expression(depth: Int = 0) throws -> Expression {
        guard depth < 64, cursor < tokens.count else { throw location.error("Missing expression or nesting limit exceeded") }
        let token = tokens[cursor]; cursor += 1
        switch token {
        case .string(let value): return .literal(.string(value))
        case .number(let value): return .literal(.number(value))
        case .variable(let name): return .variable(name)
        case .identifier("true"): return .literal(.bool(true))
        case .identifier("false"): return .literal(.bool(false))
        case .identifier(let name):
            guard consume(.leftParen) else { throw location.error("Expected '(' after function '\(name)'; variables require '$'") }
            var args: [Argument] = []
            if !consume(.rightParen) {
                repeat { args.append(try argument(depth: depth + 1)) } while consume(.comma)
                guard consume(.rightParen) else { throw location.error("Expected ')' after function arguments") }
            }
            try checkDuplicates(args)
            return .call(name, args)
        default: throw location.error("Expected a value, variable, or function")
        }
    }

    mutating func argument(depth: Int) throws -> Argument {
        var name: String?
        if cursor + 1 < tokens.count, case .identifier(let candidate) = tokens[cursor], tokens[cursor + 1] == .equals {
            name = candidate; cursor += 2
        }
        return Argument(name: name, expression: try expression(depth: depth))
    }
    mutating func namedArguments() throws -> [Argument] {
        var args: [Argument] = []
        while cursor < tokens.count {
            let arg = try argument(depth: 0)
            guard arg.name != nil else { throw location.error("#str parameters must be named") }
            args.append(arg)
        }
        try checkDuplicates(args)
        return args
    }
    func checkDuplicates(_ args: [Argument]) throws {
        let names = args.compactMap(\.name)
        guard Set(names).count == names.count else { throw location.error("Duplicate named argument") }
    }
    mutating func consume(_ token: Token) -> Bool {
        guard cursor < tokens.count && tokens[cursor] == token else { return false }
        cursor += 1; return true
    }
    mutating func completeExpression() throws -> Expression {
        let result = try expression()
        guard cursor == tokens.count else { throw location.error("Unexpected trailing expression tokens") }
        return result
    }
}

func validName(_ value: String) -> Bool {
    value.range(of: #"^[A-Za-z_][A-Za-z0-9_]*$"#, options: .regularExpression) != nil
}
func splitKey(_ value: String) throws -> (String, String) {
    let parts = value.components(separatedBy: "::")
    guard parts.count == 2, validName(parts[0]),
          parts[1].range(of: #"^[A-Za-z_][A-Za-z0-9_.-]*$"#, options: .regularExpression) != nil else {
        throw TemplateError("Invalid namespaced string key '\(value)'; expected namespace::key")
    }
    return (parts[0], parts[1])
}
