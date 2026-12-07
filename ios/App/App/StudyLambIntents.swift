import AppIntents
import Foundation

/// Where a Siri or Shortcuts action sends the student inside the app.
/// The app reads the saved route when it comes to the front and opens that page.
let studyLambPendingRouteKey = "studylamb.pendingRoute"
let studyLambAllowedRoutes: Set<String> = ["/start", "/courses", "/streak"]

@available(iOS 16.0, *)
struct StartStudySessionIntent: AppIntent {
    static let title: LocalizedStringResource = "Start a study session"
    static let description = IntentDescription("Opens StudyLamb on your latest class so you can start studying.")
    static let openAppWhenRun: Bool = true

    func perform() async throws -> some IntentResult {
        UserDefaults.standard.set("/start", forKey: studyLambPendingRouteKey)
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenFlashcardsIntent: AppIntent {
    static let title: LocalizedStringResource = "Open flashcards"
    static let description = IntentDescription("Opens your StudyLamb classes so you can pick a flashcard set.")
    static let openAppWhenRun: Bool = true

    func perform() async throws -> some IntentResult {
        UserDefaults.standard.set("/courses", forKey: studyLambPendingRouteKey)
        return .result()
    }
}

@available(iOS 16.0, *)
struct ShowStreakIntent: AppIntent {
    static let title: LocalizedStringResource = "Show my streak"
    static let description = IntentDescription("Opens your StudyLamb study streak.")
    static let openAppWhenRun: Bool = true

    func perform() async throws -> some IntentResult {
        UserDefaults.standard.set("/streak", forKey: studyLambPendingRouteKey)
        return .result()
    }
}

@available(iOS 16.0, *)
struct StudyLambShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: StartStudySessionIntent(),
            phrases: ["Start a study session in \(.applicationName)", "Study with \(.applicationName)"],
            shortTitle: "Study session",
            systemImageName: "book.fill"
        )
        AppShortcut(
            intent: OpenFlashcardsIntent(),
            phrases: ["Open flashcards in \(.applicationName)", "Show my flashcards in \(.applicationName)"],
            shortTitle: "Flashcards",
            systemImageName: "rectangle.stack.fill"
        )
        AppShortcut(
            intent: ShowStreakIntent(),
            phrases: ["Show my streak in \(.applicationName)", "What is my \(.applicationName) streak"],
            shortTitle: "My streak",
            systemImageName: "flame.fill"
        )
    }
}
