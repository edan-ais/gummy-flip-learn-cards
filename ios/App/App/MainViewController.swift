import UIKit
import Capacitor
import WidgetKit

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

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(StudyLambWidgetPlugin())
    }
}
