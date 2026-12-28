import Foundation
import UIKit
import Capacitor
import ContactsUI
import GoMarketMe
import SideShift
import StoreKit

/// GoMarketMe and SideShift creator tracking, plus the system contact picker (which needs no Contacts permission:
/// the app only ever receives the people the user taps).
@objc(StudyLambGrowthPlugin)
public class StudyLambGrowthPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    public let identifier = "StudyLambGrowthPlugin"
    public let jsName = "StudyLambGrowth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "redeemCode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncPurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickContacts", returnType: CAPPluginReturnPromise)
    ]
    private var pickCall: CAPPluginCall?

    static var apiKey: String {
        (Bundle.main.object(forInfoDictionaryKey: "GoMarketMeAPIKey") as? String) ?? ""
    }

    static var sideShiftKey: String {
        (Bundle.main.object(forInfoDictionaryKey: "SideShiftAppKey") as? String) ?? ""
    }

    /// Creator codes only: no pasteboard read (no "Allow Paste" prompt) and no identify() call, so no
    /// email or phone is sent and no tracking permission is needed.
    private static let startSideShift: Void = {
        let key = sideShiftKey
        guard !key.isEmpty else { return }
        SideShift.configure(appKey: key, options: SideShift.Options(readsPasteboardOnInstall: false))
    }()

    @objc func start(_ call: CAPPluginCall) {
        _ = Self.startSideShift
        let key = Self.apiKey
        guard !key.isEmpty else { call.resolve(["started": false]); return }
        Task {
            if !GoMarketMe.shared.isInitialized { _ = await GoMarketMe.shared.initialize(apiKey: key) }
            call.resolve(["started": GoMarketMe.shared.isInitialized])
        }
    }

    @objc func redeemCode(_ call: CAPPluginCall) {
        let code = call.getString("code") ?? ""
        let savedBySideShift = !Self.sideShiftKey.isEmpty && SideShift.applyCode(code)
        Task {
            do {
                _ = try await GoMarketMe.shared.redeemReferralCode(code)
                call.resolve(["confirmed": true])
            } catch {
                // SideShift checks codes on its server and gives no answer back.
                if savedBySideShift { call.resolve(["confirmed": false]) } else { call.reject("Code not accepted") }
            }
        }
    }

    @objc func syncPurchases(_ call: CAPPluginCall) {
        Task {
            _ = await GoMarketMe.shared.syncAllTransactions()
            if !Self.sideShiftKey.isEmpty {
                // Both SDKs ignore purchases they have already sent.
                for await result in Transaction.all { SideShift.track(result) }
                SideShift.flush()
            }
            call.resolve()
        }
    }

    @objc func pickContacts(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pickCall?.resolve(["phones": []])
            self.pickCall = call
            let picker = CNContactPickerViewController()
            picker.delegate = self
            picker.predicateForEnablingContact = NSPredicate(format: "phoneNumbers.@count > 0")
            self.bridge?.viewController?.present(picker, animated: true)
        }
    }

    public func contactPicker(_ picker: CNContactPickerViewController, didSelect contacts: [CNContact]) {
        let phones = contacts.compactMap { $0.phoneNumbers.first?.value.stringValue }
        pickCall?.resolve(["phones": phones])
        pickCall = nil
    }

    public func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        pickCall?.resolve(["phones": []])
        pickCall = nil
    }
}
