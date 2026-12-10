import Foundation
import SiteEngine

struct Configuration: Decodable {
    struct LocaleConfiguration: Decodable { let path: String; let formatLocale: String }
    struct Page: Decodable { let template: String; let path: String }
    struct SharedPage: Decodable { let template: String; let path: String; let locale: String }
    let locales: [String: LocaleConfiguration]
    let pages: [Page]
    let sharedPages: [SharedPage]?
}

do {
    let args = Array(CommandLine.arguments.dropFirst())
    guard args.count == 4, args[0] == "--source", args[2] == "--output" else {
        throw NSError(domain: "Usage: sitegen --source SOURCE_DIRECTORY --output NEW_OUTPUT_DIRECTORY", code: 1)
    }
    let source = URL(fileURLWithPath: args[1]).standardizedFileURL
    let output = URL(fileURLWithPath: args[3]).standardizedFileURL
    let config = try JSONDecoder().decode(Configuration.self, from: Data(contentsOf: source.appendingPathComponent("site.json")))
    let engine = try Engine(sourceDirectory: source, locales: config.locales.mapValues(\.formatLocale))
    var rendered: [String: String] = [:]
    func add(template: String, path: String, locale: String) throws {
        guard !path.hasPrefix("/"), !path.split(separator: "/").contains(".."),
              !path.split(separator: "/").contains("."), path.hasSuffix(".html"),
              !path.contains("//"), rendered[path] == nil else {
            throw NSError(domain: "Invalid or duplicate output route: \(path)", code: 1)
        }
        rendered[path] = try engine.render(template: template, locale: locale)
    }
    for locale in config.locales.keys.sorted() {
        for page in config.pages {
            let path = config.locales[locale]!.path + "/" + page.path
            try add(template: page.template, path: path, locale: locale)
        }
    }
    for page in config.sharedPages ?? [] {
        try add(template: page.template, path: page.path, locale: page.locale)
    }
    guard !FileManager.default.fileExists(atPath: output.path) else {
        throw NSError(domain: "Output already exists; choose a new directory: \(output.path)", code: 1)
    }
    try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
    for path in rendered.keys.sorted() {
        let url = output.appendingPathComponent(path)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try rendered[path]!.write(to: url, atomically: true, encoding: .utf8)
        print(path)
    }
} catch {
    FileHandle.standardError.write(Data("\(error)\n".utf8))
    exit(1)
}
