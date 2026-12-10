// swift-tools-version: 6.0
import PackageDescription
let package = Package(
    name: "WebsiteTemplateEngine",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "sitegen", targets: ["sitegen"])],
    targets: [
        .target(name: "SiteEngine"),
        .executableTarget(name: "sitegen", dependencies: ["SiteEngine"])
    ]
)
