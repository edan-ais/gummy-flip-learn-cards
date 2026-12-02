import SwiftUI
import StoreKit

@main
struct StudyLambClipApp: App {
    var body: some Scene { WindowGroup { ClipRoot() } }
}

private let blue = Color(red: 0.243, green: 0.435, blue: 0.639)
private let bg = Color(red: 0.949, green: 0.965, blue: 0.980)

struct Q { let q: String; let a: [String]; let c: Int; let ok: String }
private let questions = [
    Q(q: "Which works better for remembering?", a: ["Re-reading your notes", "Testing yourself with flashcards"], c: 1, ok: "Yes! Recall beats re-reading."),
    Q(q: "The best time to review a card is...", a: ["Right when you're about to forget it", "Never, once is enough"], c: 0, ok: "Spot on. That's spaced review."),
    Q(q: "Studying 10 minutes a day vs. 70 on Sunday?", a: ["10 minutes a day", "70 minutes on Sunday"], c: 0, ok: "Small and steady wins."),
]

struct ClipRoot: View {
    @State private var step = 0       // 0 hello, 1...3 questions, 4 done
    @State private var picked: Int? = nil
    @State private var right = 0
    @State private var showStore = false

    var body: some View {
        ZStack {
            bg.ignoresSafeArea()
            VStack(spacing: 16) {
                if step > 0 && step < 4 {
                    ProgressView(value: Double(step - 1) + (picked == nil ? 0 : 1), total: 3).tint(.green).padding(.top, 8)
                }
                content
                Spacer(minLength: 0)
                footer
            }.padding(20)
        }
        .appStoreOverlay(isPresented: $showStore) { SKOverlay.AppClipConfiguration(position: .bottom) }
    }

    @ViewBuilder var content: some View {
        switch step {
        case 0:
            Spacer()
            bubble("Hi! I'm Professor Lamby. Try a 30-second lesson with me!")
            Image("lamby").resizable().scaledToFit().frame(maxHeight: 260).clipShape(RoundedRectangle(cornerRadius: 28))
        case 1, 2, 3:
            let q = questions[step - 1]
            bubble(picked == nil ? "Tap your answer." : (picked == q.c ? q.ok : "Not quite. Now you know!"))
            Text(q.q).font(.system(size: 24, weight: .heavy, design: .rounded)).frame(maxWidth: .infinity, alignment: .leading)
            ForEach(0..<q.a.count, id: \.self) { i in
                Button { if picked == nil { picked = i; if i == q.c { right += 1 } } } label: {
                    Text(q.a[i]).font(.system(size: 16, weight: .bold, design: .rounded)).foregroundColor(.primary)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                        .background(RoundedRectangle(cornerRadius: 16).fill(color(i, q))).overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.gray.opacity(0.3)))
                }
            }
        default:
            Spacer()
            bubble("Nice! \(right) of 3 right. Want to turn YOUR notes into cards like these?")
            Image("lamby").resizable().scaledToFit().frame(maxHeight: 220).clipShape(RoundedRectangle(cornerRadius: 28))
        }
    }

    func color(_ i: Int, _ q: Q) -> Color {
        guard let p = picked else { return .white }
        if i == q.c { return Color.green.opacity(0.25) }
        return p == i ? Color.red.opacity(0.2) : .white
    }

    func bubble(_ t: String) -> some View {
        Text(t).font(.system(size: 18, weight: .heavy, design: .rounded)).padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 18).fill(Color.white))
    }

    @ViewBuilder var footer: some View {
        if step == 4 {
            Button("GET THE FULL APP") { showStore = true }.buttonStyle(Pill())
        } else {
            Button(step == 0 ? "START" : (step == 3 ? "FINISH" : "CONTINUE")) { step += 1; picked = nil }
                .buttonStyle(Pill()).disabled(step > 0 && picked == nil)
        }
    }
}

struct Pill: ButtonStyle {
    @Environment(\.isEnabled) var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(.system(size: 15, weight: .heavy, design: .rounded)).foregroundColor(.white)
            .frame(maxWidth: .infinity).frame(height: 52)
            .background(RoundedRectangle(cornerRadius: 16).fill(enabled ? blue : Color.gray.opacity(0.4)))
            .opacity(configuration.isPressed ? 0.8 : 1)
    }
}
