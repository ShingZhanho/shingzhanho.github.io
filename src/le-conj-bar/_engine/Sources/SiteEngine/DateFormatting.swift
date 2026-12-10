import Foundation

/// Uses Foundation's Unicode date templates, with explicit locale, Gregorian
/// calendar and zone. No formatter depends on the build machine's preferences.
enum DateFormatting {
    static func format(_ input: String, template: String, locale: String, timeZone: String?) throws -> String {
        let allowed = timeZone == nil ? "yMLdEc" : "yMLdEcjHhKkmsSa"
        guard !template.isEmpty, template.allSatisfy({ allowed.contains($0) }) else {
            throw TemplateError("Invalid date template '\(template)'; use Unicode field templates such as yMMMMd or yMMMMdjm, not fixed-format punctuation")
        }
        let date = try parse(input, timestamp: timeZone != nil)
        let zone: TimeZone
        if let name = timeZone {
            guard name == "UTC" || name.contains("/"), let resolved = TimeZone(identifier: name) else {
                throw TemplateError("Unknown target time zone '\(name)'; use UTC or an IANA identifier")
            }
            zone = resolved
        } else { zone = TimeZone(secondsFromGMT: 0)! }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: locale)
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.timeZone = zone
        formatter.setLocalizedDateFormatFromTemplate(template)
        let result = formatter.string(from: date)
        guard timeZone != nil else { return result }
        return result + " " + offsetSuffix(zone.secondsFromGMT(for: date))
    }

    static func offsetSuffix(_ offset: Int) -> String {
        if offset == 0 { return "(UTC)" }
        let value = abs(offset)
        var suffix = "(UTC\(offset < 0 ? "-" : "+")\(value / 3600)"
        let minutes = value % 3600 / 60, seconds = value % 60
        if minutes != 0 || seconds != 0 { suffix += String(format: ":%02d", minutes) }
        if seconds != 0 { suffix += String(format: ":%02d", seconds) }
        return suffix + ")"
    }

    /// Accepts YYYY-MM-DD or a timestamp with seconds and a required UTC offset.
    /// Components are round-tripped to reject normalization of impossible dates.
    static func parse(_ input: String, timestamp: Bool) throws -> Date {
        let pattern = timestamp
            ? #"^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(\.[0-9]{1,9})?(Z|[+-][0-9]{2}:[0-9]{2})$"#
            : #"^([0-9]{4})-([0-9]{2})-([0-9]{2})$"#
        let regex = try NSRegularExpression(pattern: pattern)
        guard let match = regex.firstMatch(in: input, range: NSRange(input.startIndex..., in: input)) else {
            throw TemplateError(timestamp ? "Expected ISO timestamp with seconds and explicit offset: '\(input)'" : "Expected ISO date YYYY-MM-DD: '\(input)'")
        }
        func group(_ i: Int) -> String {
            guard let range = Range(match.range(at: i), in: input) else { return "" }
            return String(input[range])
        }
        let year = Int(group(1))!, month = Int(group(2))!, day = Int(group(3))!
        let hour = timestamp ? Int(group(4))! : 0
        let minute = timestamp ? Int(group(5))! : 0
        let second = timestamp ? Int(group(6))! : 0
        guard year >= 1, (1...12).contains(month), (1...31).contains(day), hour < 24, minute < 60, second < 60 else { throw TemplateError("Invalid ISO date components: '\(input)'") }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let components = DateComponents(year: year, month: month, day: day, hour: hour, minute: minute, second: second)
        guard let local = calendar.date(from: components),
              calendar.dateComponents([.year, .month, .day, .hour, .minute, .second], from: local) == components else { throw TemplateError("Impossible ISO date: '\(input)'") }
        if !timestamp { return local }
        let zone = group(8)
        var offset = 0
        if zone != "Z" {
            let fields = zone.dropFirst().split(separator: ":").map { Int($0)! }
            guard fields[0] < 24, fields[1] < 60 else { throw TemplateError("Invalid ISO UTC offset: '\(zone)'") }
            offset = (fields[0] * 3600 + fields[1] * 60) * (zone.first == "-" ? -1 : 1)
        }
        return local.addingTimeInterval((Double(group(7)) ?? 0) - Double(offset))
    }
}
