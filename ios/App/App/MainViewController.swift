import UIKit
import Capacitor
import WidgetKit
import AudioToolbox
import WebKit

let studyLambGroup = "group.com.waiwiser.studylamb"

/// Receives "cards due" and "streak" from the web app and hands them to the home-screen widgets.
@objc(StudyLambWidgetPlugin)
public class StudyLambWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StudyLambWidgetPlugin"
    public let jsName = "StudyLambWidget"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)]

    @objc func update(_ call: CAPPluginCall) {
        if let d = UserDefaults(suiteName: studyLambGroup) {
            d.set(call.getInt("due") ?? 0, forKey: "due")
            d.set(call.getInt("streak") ?? 0, forKey: "streak")
            d.set(call.getString("name") ?? "", forKey: "name")
            d.set(Date().timeIntervalSince1970, forKey: "updated")
        }
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }
}

/// No Capacitor sound plugin is registered during startup. This lightweight WebKit
/// handler only forwards requests; System Sound is initialized on the first allowed play.
private final class StudyLambSoundMessageHandler: NSObject, WKScriptMessageHandler {
    weak var owner: MainViewController?
    init(owner: MainViewController) { self.owner = owner }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.handleSoundMessage(message)
    }
}

private final class StudyLambSoundPlayer {
    private static let cues: Set<String> = ["opener", "correct", "combo-small", "combo-big", "streak", "quest"]
    private var current: SystemSoundID?
    private var generation = 0

    func play(_ cue: String) {
        guard Self.cues.contains(cue),
              let url = Bundle.main.url(forResource: cue, withExtension: "wav", subdirectory: "public/sounds") else { return }
        stop()
        var id: SystemSoundID = 0
        guard AudioServicesCreateSystemSoundID(url as CFURL, &id) == kAudioServicesNoError else { return }
        current = id
        let callGeneration = generation
        AudioServicesPlaySystemSoundWithCompletion(id) { [weak self] in
            DispatchQueue.main.async {
                guard let self = self, self.generation == callGeneration else { return }
                self.stop()
            }
        }
    }

    func stop() {
        generation &+= 1
        if let id = current { AudioServicesDisposeSystemSoundID(id); current = nil }
    }
}

class MainViewController: CAPBridgeViewController {
    private var holdView: UIImageView?
    private var loadObserver: NSKeyValueObservation?
    private var soundPlayer: StudyLambSoundPlayer?
    private var pendingSound: DispatchWorkItem?
    private let soundMessageName = "studyLambSoundAfterPaint"

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(StudyLambWidgetPlugin())
        bridge?.registerPluginInstance(StudyLambGrowthPlugin())
        webView?.configuration.userContentController.add(StudyLambSoundMessageHandler(owner: self), name: soundMessageName)
        NotificationCenter.default.addObserver(self, selector: #selector(appBecameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    fileprivate func handleSoundMessage(_ message: WKScriptMessage) {
        guard message.name == soundMessageName, message.frameInfo.isMainFrame,
              let web = webView, message.webView === web,
              let source = message.frameInfo.request.url, isSoundOrigin(source),
              let body = message.body as? [String: String] else { return }
        if body["action"] == "stop" {
            pendingSound?.cancel()
            soundPlayer?.stop()
            return
        }
        guard body["action"] == "play", let cue = body["cue"] else { return }
        pendingSound?.cancel()
        let play = DispatchWorkItem { [weak self, weak web] in
            guard let self = self, let web = web, web.window != nil, !web.isHidden,
                  self.holdView == nil, UIApplication.shared.applicationState == .active,
                  let url = web.url, self.isSoundOrigin(url) else { return }
            let player = self.soundPlayer ?? StudyLambSoundPlayer()
            self.soundPlayer = player
            player.play(cue)
        }
        pendingSound = play
        // A freshly painted page may still be under the launch image. Give its fade time to finish.
        DispatchQueue.main.asyncAfter(deadline: .now() + (cue == "opener" ? 0.9 : 0), execute: play)
    }

    private func isSoundOrigin(_ url: URL) -> Bool {
        return url.scheme == "https" && url.host == "studylamb.com" && (url.port == nil || url.port == 443)
    }

    /// A Siri or Shortcuts action (see StudyLambIntents.swift) saved a page to open. Wait for the web app to load, then go there.
    @objc private func appBecameActive() { openPendingRoute(attempt: 0) }

    private func openPendingRoute(attempt: Int) {
        let d = UserDefaults.standard
        guard let route = d.string(forKey: studyLambPendingRouteKey), studyLambAllowedRoutes.contains(route) else {
            d.removeObject(forKey: studyLambPendingRouteKey)
            return
        }
        guard let wv = webView, wv.url != nil, !wv.isLoading else {
            if attempt < 24 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.openPendingRoute(attempt: attempt + 1) } }
            return
        }
        d.removeObject(forKey: studyLambPendingRouteKey)
        wv.evaluateJavaScript("window.location.assign('\(route)')", completionHandler: nil)
    }

    /// Keeps the Lamby launch image on screen until the web app has loaded, so there is no plain purple gap.
    override func viewDidLoad() {
        super.viewDidLoad()
        guard let wv = webView, let img = UIImage(named: "Splash") else { return }
        let v = UIImageView(image: img)
        v.contentMode = .scaleAspectFill
        v.clipsToBounds = true
        v.backgroundColor = UIColor(red: 0.7686, green: 0.6549, blue: 0.9608, alpha: 1)
        v.frame = view.bounds
        v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(v)
        holdView = v
        loadObserver = wv.observe(\.estimatedProgress, options: [.new]) { [weak self] web, _ in
            if web.estimatedProgress >= 1.0 {
                DispatchQueue.main.async { self?.dismissHold(after: 0.5) }
            }
        }
        // Never trap the user behind the image if the network is slow.
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in self?.dismissHold(after: 0) }
    }

    private func dismissHold(after delay: TimeInterval) {
        guard let v = holdView else { return }
        holdView = nil
        loadObserver?.invalidate()
        loadObserver = nil
        UIView.animate(withDuration: 0.3, delay: delay, options: [], animations: { v.alpha = 0 }, completion: { _ in v.removeFromSuperview() })
    }
}
