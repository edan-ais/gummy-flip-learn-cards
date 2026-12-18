import UIKit
import Capacitor
import WidgetKit
import AudioToolbox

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

/// Short UI sounds, using the system sound service so the Ring/Silent switch and
/// system sound preference remain in control. Does not change the media audio session.
@objc(StudyLambSoundsPlugin)
public class StudyLambSoundsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StudyLambSoundsPlugin"
    public let jsName = "StudyLambSounds"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]
    private let cues: Set<String> = ["opener", "correct", "combo-small", "combo-big", "streak", "quest"]
    private var current: SystemSoundID?
    private var generation = 0

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState == .active,
                  let cue = call.getString("cue"), self.cues.contains(cue),
                  let url = Bundle.main.url(forResource: cue, withExtension: "wav", subdirectory: "public/sounds")
            else { call.resolve(); return }
            self.stopCurrent()
            var id: SystemSoundID = 0
            if AudioServicesCreateSystemSoundID(url as CFURL, &id) == kAudioServicesNoError {
                self.current = id
                let generation = self.generation
                AudioServicesPlaySystemSoundWithCompletion(id) {
                    DispatchQueue.main.async {
                        if self.generation == generation { self.stopCurrent() }
                    }
                }
            }
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.stopCurrent(); call.resolve() }
    }

    private func stopCurrent() {
        generation &+= 1
        if let id = current { AudioServicesDisposeSystemSoundID(id); current = nil }
    }
}

class MainViewController: CAPBridgeViewController {
    private var holdView: UIImageView?
    private var loadObserver: NSKeyValueObservation?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(StudyLambWidgetPlugin())
        // Keep the iOS sound bridge out of cold launch until TestFlight boot is verified.
        NotificationCenter.default.addObserver(self, selector: #selector(appBecameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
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
