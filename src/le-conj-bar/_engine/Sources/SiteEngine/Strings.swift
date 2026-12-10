import Foundation

/// A translation is text, not HTML or a second template. Brace escaping is
/// processed once, before substituting opaque argument values.
struct Message {
    enum Part { case literal(String), field(String) }
    let parts: [Part]
    let fields: Set<String>
    init(_ text: String) throws {
        let chars = Array(text)
        var index = 0
        var parts: [Part] = []
        var literal = ""
        var fields = Set<String>()
        while index < chars.count {
            let c = chars[index]
            if c == "{" || c == "}" {
                if index + 1 < chars.count && chars[index + 1] == c {
                    literal.append(c); index += 2; continue
                }
                guard c == "{" else { throw TemplateError("Unescaped '}' in translation") }
                parts.append(.literal(literal)); literal = ""
                index += 1
                let start = index
                while index < chars.count && chars[index] != "}" { index += 1 }
                guard index < chars.count else { throw TemplateError("Unclosed translation field") }
                let field = String(chars[start..<index])
                guard validName(field) else { throw TemplateError("Invalid translation field '{\(field)}'") }
                fields.insert(field); parts.append(.field(field)); index += 1
            } else { literal.append(c); index += 1 }
        }
        parts.append(.literal(literal))
        self.parts = parts; self.fields = fields
    }
    func render(_ args: [String: Value]) throws -> String {
        let names = Set(args.keys)
        guard names == fields else {
            throw TemplateError("Parameter mismatch; missing: \(fields.subtracting(names).sorted()); unexpected: \(names.subtracting(fields).sorted())")
        }
        return parts.map { part in
            switch part { case .literal(let s): return s; case .field(let name): return args[name]!.text }
        }.joined()
    }
}

struct Catalogue {
    private var messages: [String: [String: Message]] = [:]
    init(directory: URL, locales: [String]) throws {
        let files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil).filter { $0.pathExtension == "json" }.sorted { $0.path < $1.path }
        for file in files {
            let ns = file.deletingPathExtension().lastPathComponent
            guard validName(ns) else { throw TemplateError("\(file.path): Invalid namespace") }
            let data = try Data(contentsOf: file)
            let entries: [String: [String: String]]
            do { entries = try JSONDecoder().decode([String: [String: String]].self, from: data) }
            catch { throw TemplateError("\(file.path): Invalid string catalogue: \(error)") }
            for key in entries.keys.sorted() {
                let qualified = "\(ns)::\(key)"
                _ = try splitKey(qualified)
                var variants: [String: Message] = [:]
                var fields: Set<String>?
                // Some pages intentionally exist only in particular languages. Missing
                // variants remain errors when referenced, not when unused.
                for locale in entries[key]!.keys.sorted() {
                    guard locales.contains(locale) else { throw TemplateError("\(file.path): Unknown locale '\(locale)'") }
                    let text = entries[key]![locale]!
                    do {
                        let message = try Message(text)
                        if let fields, fields != message.fields { throw TemplateError("Placeholder names differ between languages") }
                        fields = message.fields
                        variants[locale] = message
                    } catch { throw TemplateError("\(file.path): \(qualified) [\(locale)]: \(error)") }
                }
                messages[qualified] = variants
            }
        }
    }
    func render(_ key: String, locale: String, args: [String: Value]) throws -> String {
        _ = try splitKey(key)
        guard let message = messages[key]?[locale] else { throw TemplateError("\(key) [\(locale)]: Missing string or translation") }
        do { return try message.render(args) }
        catch { throw TemplateError("\(key) [\(locale)]: \(error)") }
    }
}

func escapeHTML(_ text: String) -> String {
    text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
        .replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
        .replacingOccurrences(of: "'", with: "&#39;")
}
