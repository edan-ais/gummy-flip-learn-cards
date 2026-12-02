import WidgetKit
import SwiftUI

private let group = "group.com.waiwiser.studylamb" // shared storage is skipped until the App Group can be provisioned

struct Snap: TimelineEntry {
    let date: Date
    let due: Int
    let streak: Int
    let name: String
}

struct Provider: TimelineProvider {
    private func load() -> Snap {
        let d = UserDefaults(suiteName: group)
        return Snap(date: Date(), due: d?.integer(forKey: "due") ?? 0, streak: d?.integer(forKey: "streak") ?? 0, name: d?.string(forKey: "name") ?? "")
    }
    func placeholder(in context: Context) -> Snap { Snap(date: Date(), due: 12, streak: 5, name: "") }
    func getSnapshot(in context: Context, completion: @escaping (Snap) -> Void) { completion(context.isPreview ? placeholder(in: context) : load()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Snap>) -> Void) {
        completion(Timeline(entries: [load()], policy: .after(Date().addingTimeInterval(30 * 60))))
    }
}

private let blue = Color(red: 0.243, green: 0.435, blue: 0.639)
private let bg = Color(red: 0.949, green: 0.965, blue: 0.980)

struct Lamby: View {
    var size: CGFloat
    var body: some View {
        Image("lamby").resizable().scaledToFit().frame(width: size, height: size).clipShape(RoundedRectangle(cornerRadius: size * 0.25))
    }
}

struct DueView: View {
    let e: Snap
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack { Lamby(size: 30); Spacer() }
            Spacer(minLength: 0)
            Text("\(e.due)").font(.system(size: 44, weight: .heavy, design: .rounded)).foregroundColor(blue).minimumScaleFactor(0.6)
            Text(e.due == 1 ? "card due today" : "cards due today").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundColor(.secondary)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct StreakView: View {
    let e: Snap
    var body: some View {
        VStack(spacing: 2) {
            Text("🔥").font(.system(size: 30))
            Text("\(e.streak)").font(.system(size: 44, weight: .heavy, design: .rounded)).foregroundColor(Color.orange).minimumScaleFactor(0.6)
            Text(e.streak == 1 ? "day streak" : "day streak").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundColor(.secondary)
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct LambyView: View {
    let e: Snap
    private var message: String {
        if e.due > 0 { return e.due == 1 ? "One card is waiting. Quick one?" : "\(e.due) cards are waiting. You've got this!" }
        if e.streak > 0 { return "All caught up! Keep your \(e.streak)-day streak going." }
        return "Ready when you are. Open StudyLamb for a quick round."
    }
    var body: some View {
        HStack(spacing: 10) {
            Lamby(size: 56)
            Text(message).font(.system(size: 15, weight: .bold, design: .rounded)).foregroundColor(.primary).fixedSize(horizontal: false, vertical: true)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

extension View {
    @ViewBuilder func widgetBG() -> some View {
        if #available(iOS 17.0, *) { self.containerBackground(bg, for: .widget) } else { self.padding().background(bg) }
    }
}

struct DueWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StudyLambDue", provider: Provider()) { DueView(e: $0).widgetBG() }
            .configurationDisplayName("Cards due").description("How many cards are ready to review today.").supportedFamilies([.systemSmall])
    }
}
struct StreakWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StudyLambStreak", provider: Provider()) { StreakView(e: $0).widgetBG() }
            .configurationDisplayName("Study streak").description("Your daily study streak.").supportedFamilies([.systemSmall])
    }
}
struct LambyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StudyLambLamby", provider: Provider()) { LambyView(e: $0).widgetBG() }
            .configurationDisplayName("Lamby says").description("A friendly nudge from Professor Lamby.").supportedFamilies([.systemMedium])
    }
}

@main
struct StudyLambWidgetBundle: WidgetBundle {
    var body: some Widget { DueWidget(); StreakWidget(); LambyWidget() }
}
