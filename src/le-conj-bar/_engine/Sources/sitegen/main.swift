import Foundation
import SiteEngine

struct Configuration: Decodable {
    struct LocaleConfiguration: Decodable { let path: String; let formatLocale: String }
    struct Page: Decodable { let template: String; let path: String }
    let locales: [String: LocaleConfiguration]
    let pages: [Page]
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
    for locale in config.locales.keys.sorted() {
        for page in config.pages {
            let path = config.locales[locale]!.path + "/" + page.path
            guard !path.hasPrefix("/"), !path.split(separator: "/").contains(".."), rendered[path] == nil else {
                throw NSError(domain: "Invalid or duplicate output route: \(path)", code: 1)
            }
            rendered[path] = try engine.render(template: page.template, locale: locale)
        }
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
