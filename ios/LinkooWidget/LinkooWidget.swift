import SwiftUI
import WidgetKit

struct LinkooEntry: TimelineEntry {
    let date: Date
}

struct LinkooProvider: TimelineProvider {
    func placeholder(in context: Context) -> LinkooEntry {
        LinkooEntry(date: Date())
    }

    func getSnapshot(in context: Context, completion: @escaping (LinkooEntry) -> Void) {
        completion(LinkooEntry(date: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<LinkooEntry>) -> Void) {
        completion(Timeline(entries: [LinkooEntry(date: Date())], policy: .never))
    }
}

enum Palette {
    static let ink = Color(red: 0x31 / 255, green: 0x26 / 255, blue: 0x3B / 255)
    static let cream = Color(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255)

    static let background = dynamic(
        light: UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 1),
        dark: UIColor(red: 0x14 / 255, green: 0x14 / 255, blue: 0x1C / 255, alpha: 1)
    )
    static let tile = dynamic(
        light: UIColor(red: 0xF4 / 255, green: 0xED / 255, blue: 0xED / 255, alpha: 1),
        dark: UIColor(red: 0x2A / 255, green: 0x2A / 255, blue: 0x36 / 255, alpha: 1)
    )
    static let foreground = dynamic(
        light: UIColor(red: 0x31 / 255, green: 0x26 / 255, blue: 0x3B / 255, alpha: 1),
        dark: UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 1)
    )
    static let secondary = dynamic(
        light: UIColor(red: 0x31 / 255, green: 0x26 / 255, blue: 0x3B / 255, alpha: 0.6),
        dark: UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 0.6)
    )

    private static func dynamic(light: UIColor, dark: UIColor) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? dark : light })
    }
}

struct FieldBar: View {
    var body: some View {
        HStack(spacing: 10) {
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 22, height: 22)
            Text("Pregúntale a Linkoo")
                .font(.system(size: 15, weight: .regular))
                .foregroundStyle(Palette.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.tile)
    }
}

struct ActionTile: View {
    let symbol: String
    let label: String
    let url: String

    var body: some View {
        Link(destination: URL(string: url)!) {
            Image(systemName: symbol)
                .font(.system(size: 20, weight: .regular))
                .foregroundStyle(Palette.foreground)
                .widgetAccentable()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Palette.tile)
        }
        .accessibilityLabel(label)
    }
}

struct MediumView: View {
    var body: some View {
        VStack(spacing: 8) {
            Link(destination: URL(string: "linkoo://ask")!) {
                FieldBar()
            }
            .accessibilityLabel("Pregúntale a Linkoo")
            HStack(spacing: 8) {
                ActionTile(symbol: "camera", label: "Tomar foto", url: "linkoo://camera")
                ActionTile(symbol: "photo.on.rectangle", label: "Elegir fotos", url: "linkoo://photos")
                ActionTile(symbol: "mic", label: "Nota de voz", url: "linkoo://voice")
                ActionTile(symbol: "waveform", label: "Llamada de voz", url: "linkoo://call")
            }
        }
    }
}

struct SmallView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 28, height: 28)
            Text("Pregúntale a Linkoo")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Palette.foreground)
                .lineLimit(2)
            Spacer(minLength: 0)
            ActionTile(symbol: "mic", label: "Nota de voz", url: "linkoo://voice")
                .frame(height: 40)
        }
        .widgetURL(URL(string: "linkoo://ask"))
    }
}

struct CircularView: View {
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            Image(systemName: "bubble.left")
                .font(.system(size: 20, weight: .regular))
                .widgetAccentable()
        }
        .widgetURL(URL(string: "linkoo://ask"))
        .accessibilityLabel("Pregúntale a Linkoo")
    }
}

struct LinkooWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: LinkooEntry

    var body: some View {
        switch family {
        case .systemSmall:
            SmallView()
        case .accessoryCircular:
            CircularView()
        default:
            MediumView()
        }
    }
}

struct LinkooWidget: Widget {
    let kind = "LinkooWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: LinkooProvider()) { entry in
            LinkooWidgetView(entry: entry)
                .containerBackground(for: .widget) {
                    Palette.background
                }
        }
        .configurationDisplayName("Linkoo")
        .description("Pregúntale a Linkoo, toma una foto o envía una nota de voz.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    }
}
