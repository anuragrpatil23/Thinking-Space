import Foundation
import Capacitor
import Security

/// Keeps the app's keys (AI keys and sign-ins, the GitHub token) in the system
/// Keychain, one generic-password item per name.
///
/// ⚠ SECURITY-CRITICAL. The names are a fixed list, so this is not a general
/// store. Items are `AfterFirstUnlockThisDeviceOnly`: readable once the device
/// has been unlocked since it started, never synced to iCloud, never restored
/// onto another device from a backup. The rules above it are in
/// electron/src/lego_blocks/aiKeysCoreBlock.ts and docs/contracts/SECURITY.md.
@objc(SecretStorePlugin)
public class SecretStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SecretStorePlugin"
    public let jsName = "SecretStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
    ]

    /// Fixed for good: a different name would leave every saved key behind.
    private static let service = "thinking-space.secrets"
    private static let names: Set<String> = ["ai-keys", "github-token"]
    private let queue = DispatchQueue(label: "thinking-space.secrets")

    private func item(_ call: CAPPluginCall) -> [String: Any]? {
        guard let name = call.getString("name"), Self.names.contains(name) else {
            call.reject("That is not a secret this app keeps.")
            return nil
        }
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.service,
            kSecAttrAccount as String: name,
        ]
    }

    private func refuse(_ call: CAPPluginCall, _ status: OSStatus) {
        call.reject("The Keychain did not answer (\(status)).", String(status))
    }

    /// `value` is null when nothing is saved. Any other trouble is an error, never "nothing saved".
    @objc func get(_ call: CAPPluginCall) {
        guard var query = item(call) else { return }
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        queue.async {
            var found: CFTypeRef?
            let status = SecItemCopyMatching(query as CFDictionary, &found)
            if status == errSecItemNotFound {
                call.resolve(["value": NSNull()])
                return
            }
            guard status == errSecSuccess, let data = found as? Data, let value = String(data: data, encoding: .utf8) else {
                self.refuse(call, status)
                return
            }
            call.resolve(["value": value])
        }
    }

    /// Changes the item in place, so the old value is there until the new one is.
    @objc func set(_ call: CAPPluginCall) {
        guard let query = item(call) else { return }
        guard let value = call.getString("value") else {
            call.reject("There is nothing to save.")
            return
        }
        let content: [String: Any] = [
            kSecValueData as String: Data(value.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        queue.async {
            var status = SecItemUpdate(query as CFDictionary, content as CFDictionary)
            if status == errSecItemNotFound {
                status = SecItemAdd(query.merging(content) { _, new in new } as CFDictionary, nil)
            }
            if status == errSecSuccess { call.resolve() } else { self.refuse(call, status) }
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let query = item(call) else { return }
        queue.async {
            let status = SecItemDelete(query as CFDictionary)
            if status == errSecSuccess || status == errSecItemNotFound { call.resolve() } else { self.refuse(call, status) }
        }
    }
}
