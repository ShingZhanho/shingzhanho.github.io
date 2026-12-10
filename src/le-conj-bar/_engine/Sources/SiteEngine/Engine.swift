import Foundation

/// A reusable engine instance owns one product's templates, variables and
/// catalogues. All includes are parsed before rendering; output is plain HTML.
public final class Engine {
    private let root: URL
    private let catalogue: Catalogue
    private let variables: [String: Value]
    private let locales: [String: String]
    private var cache: [String: [Node]] = [:]

    public init(sourceDirectory: URL, locales: [String: String]) throws {
        guard !locales.isEmpty else { throw TemplateError("At least one locale must be supplied") }
        self.locales = locales
        root = sourceDirectory.appendingPathComponent("templates").standardizedFileURL.resolvingSymlinksInPath()
        catalogue = try Catalogue(directory: sourceDirectory.appendingPathComponent("strings"), locales: locales.keys.sorted())
        let url = sourceDirectory.appendingPathComponent("vars.json")
        guard let entries = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] else { throw TemplateError("\(url.path): vars.json must be an object") }
        var vars: [String: Value] = [:]
        for (name, raw) in entries {
            guard validName(name) else { throw TemplateError("\(url.path): Invalid variable name '\(name)'") }
            if let string = raw as? String { vars[name] = .string(string) }
            else if let number = raw as? NSNumber {
                if String(cString: number.objCType) == "c" { vars[name] = .bool(number.boolValue) }
                else if number.doubleValue.isFinite { vars[name] = .number(number.doubleValue) }
                else { throw TemplateError("\(url.path): Non-finite variable '\(name)'") }
            } else { throw TemplateError("\(url.path): Variable '\(name)' must be a string, number or boolean") }
        }
        variables = vars
    }

    public func render(template: String, locale: String) throws -> String {
        guard locales[locale] != nil else { throw TemplateError("Unknown published locale '\(locale)'") }
        let path = try resolve(template, relativeTo: root)
        try load(path, stack: [])
        // Semantic validation also visits inactive branches. This catches unknown
        // functions, variables, translations and parameter errors before publish.
        try validate(cache[path.path]!, file: path, locale: locale)
        return try render(cache[path.path]!, file: path, locale: locale)
    }

    private func resolve(_ name: String, relativeTo directory: URL) throws -> URL {
        guard !name.hasPrefix("/"), !name.isEmpty else { throw TemplateError("Template path must be relative: '\(name)'") }
        let url = directory.appendingPathComponent(name).standardizedFileURL.resolvingSymlinksInPath()
        guard url.path.hasPrefix(root.path + "/"), url.pathExtension == "html" else { throw TemplateError("Include escapes template directory or is not HTML: '\(name)'") }
        return url
    }
    private func load(_ file: URL, stack: [String]) throws {
        guard !stack.contains(file.path), stack.count < 64 else { throw TemplateError("Circular include or depth limit: \((stack + [file.path]).joined(separator: " → "))") }
        if cache[file.path] != nil { return }
        let text = try String(contentsOf: file, encoding: .utf8)
        var parser = try TemplateParser(source: text, file: file.path)
        let nodes = try parser.parse()
        func loadIncludes(_ nodes: [Node]) throws {
            for node in nodes {
                switch node {
                case .include(let name, let location):
                    do { try load(resolve(name, relativeTo: file.deletingLastPathComponent()), stack: stack + [file.path]) }
                    catch { throw location.error(String(describing: error)) }
                case .conditional(let branches, let fallback, _):
                    for (_, children, _) in branches { try loadIncludes(children) }
                    try loadIncludes(fallback)
                default: break
                }
            }
        }
        try loadIncludes(nodes)
        cache[file.path] = nodes
    }
    private func located<T>(_ location: Location, locale: String, _ action: () throws -> T) throws -> T {
        do { return try action() } catch { throw location.error("[\(locale)] \(error)") }
    }
    private func arguments(_ args: [Argument], locale: String, depth: Int) throws -> [(String?, Value)] {
        try args.map { ($0.name, try evaluate($0.expression, locale: locale, depth: depth + 1)) }
    }
    private func named(_ args: [(String?, Value)]) throws -> [String: Value] {
        var result: [String: Value] = [:]
        for (key, value) in args {
            guard let key, result[key] == nil else { throw TemplateError("Expected unique named string parameters") }
            result[key] = value
        }
        return result
    }
    private func evaluate(_ expression: Expression, locale: String, depth: Int = 0) throws -> Value {
        guard depth < 64 else { throw TemplateError("Expression recursion limit exceeded") }
        switch expression {
        case .literal(let value): return value
        case .variable(let name):
            guard let value = variables[name] else { throw TemplateError("Unknown variable $\(name)") }
            return value
        case .call(let name, let args):
            guard ["str", "localeIsOneOf", "formatDate", "formatDateTime"].contains(name) else { throw TemplateError("Unknown function '\(name)'") }
            let values = try arguments(args, locale: locale, depth: depth)
            if name == "str" {
                guard let first = values.first, first.0 == nil, case .string(let key) = first.1 else { throw TemplateError("str() requires a string key followed by named parameters") }
                return .string(try catalogue.render(key, locale: locale, args: named(Array(values.dropFirst()))))
            }
            guard values.allSatisfy({ $0.0 == nil }) else { throw TemplateError("\(name)() accepts positional arguments only") }
            let strings = try values.map { pair -> String in
                guard case .string(let value) = pair.1 else { throw TemplateError("\(name)() expects string arguments") }
                return value
            }
            switch name {
            case "localeIsOneOf":
                guard !strings.isEmpty else { throw TemplateError("localeIsOneOf() requires at least one locale") }
                return .bool(strings.contains(locale))
            case "formatDate":
                guard strings.count == 2 else { throw TemplateError("formatDate() requires value and format") }
                return .string(try DateFormatting.format(strings[0], template: strings[1], locale: locales[locale]!, timeZone: nil))
            default:
                guard strings.count == 3 else { throw TemplateError("formatDateTime() requires value, format and target time zone") }
                return .string(try DateFormatting.format(strings[0], template: strings[1], locale: locales[locale]!, timeZone: strings[2]))
            }
        }
    }
    private func boolean(_ expression: Expression, locale: String) throws -> Bool {
        guard case .bool(let value) = try evaluate(expression, locale: locale) else { throw TemplateError("#if / #else-if requires a boolean") }
        return value
    }
    private func validate(_ nodes: [Node], file: URL, locale: String) throws {
        for node in nodes {
            switch node {
            case .text: break
            case .string(let key, let args, let location):
                try located(location, locale: locale) { _ = try catalogue.render(key, locale: locale, args: named(arguments(args, locale: locale, depth: 0))) }
            case .include(let name, let location):
                try located(location, locale: locale) {
                    let included = try resolve(name, relativeTo: file.deletingLastPathComponent())
                    try validate(cache[included.path]!, file: included, locale: locale)
                }
            case .conditional(let branches, let fallback, _):
                // Validate string availability only in the branch this locale
                // renders. Parsing and include loading still check every branch.
                var selected = fallback
                for (condition, children, location) in branches {
                    if try located(location, locale: locale, { try boolean(condition, locale: locale) }) {
                        selected = children
                        break
                    }
                }
                try validate(selected, file: file, locale: locale)
            }
        }
    }
    private func render(_ nodes: [Node], file: URL, locale: String) throws -> String {
        var output = ""
        for node in nodes {
            switch node {
            case .text(let text): output += text
            case .string(let key, let args, let location):
                output += try located(location, locale: locale) { escapeHTML(try catalogue.render(key, locale: locale, args: named(arguments(args, locale: locale, depth: 0)))) }
            case .include(let name, let location):
                output += try located(location, locale: locale) {
                    let included = try resolve(name, relativeTo: file.deletingLastPathComponent())
                    return try render(cache[included.path]!, file: included, locale: locale)
                }
            case .conditional(let branches, let fallback, _):
                var selected = fallback
                for (condition, children, _) in branches {
                    if try boolean(condition, locale: locale) { selected = children; break }
                }
                output += try render(selected, file: file, locale: locale)
            }
        }
        return output
    }
}
