import PhotosUI
import UIKit

struct PickedFile {
    let name: String
    let type: String
    let data: String
}

final class MediaPicker: NSObject {
    static let shared = MediaPicker()

    private var completion: (([PickedFile]) -> Void)?

    func presentCamera(completion: @escaping ([PickedFile]) -> Void) {
        guard UIImagePickerController.isSourceTypeAvailable(.camera) else { return }
        present(attempt: 0) { root in
            self.completion = completion
            let picker = UIImagePickerController()
            picker.sourceType = .camera
            picker.delegate = self
            root.present(picker, animated: true)
        }
    }

    func presentPhotos(completion: @escaping ([PickedFile]) -> Void) {
        present(attempt: 0) { root in
            self.completion = completion
            var configuration = PHPickerConfiguration()
            configuration.filter = .images
            configuration.selectionLimit = 10
            let picker = PHPickerViewController(configuration: configuration)
            picker.delegate = self
            root.present(picker, animated: true)
        }
    }

    private func present(attempt: Int, _ action: @escaping (UIViewController) -> Void) {
        if let root = Self.topViewController() {
            action(root)
            return
        }
        guard attempt < 20 else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
            self.present(attempt: attempt + 1, action)
        }
    }

    private static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.flatMap(\.windows).first
        var top = window?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }

    private static func encode(_ image: UIImage, index: Int) -> PickedFile? {
        let longest = max(image.size.width, image.size.height)
        let scale = longest > 2048 ? 2048 / longest : 1
        let size = CGSize(width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let resized = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        guard let jpeg = resized.jpegData(compressionQuality: 0.85) else { return nil }
        return PickedFile(name: "foto-\(Int(Date().timeIntervalSince1970))-\(index + 1).jpg", type: "image/jpeg", data: jpeg.base64EncodedString())
    }

    private func finish(_ files: [PickedFile]) {
        let handler = completion
        completion = nil
        if !files.isEmpty { handler?(files) }
    }
}

extension MediaPicker: UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        guard let image = info[.originalImage] as? UIImage else {
            finish([])
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let files = Self.encode(image, index: 0).map { [$0] } ?? []
            DispatchQueue.main.async { self.finish(files) }
        }
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        finish([])
    }
}

extension MediaPicker: PHPickerViewControllerDelegate {
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        let providers = results.map(\.itemProvider).filter { $0.canLoadObject(ofClass: UIImage.self) }
        guard !providers.isEmpty else {
            finish([])
            return
        }
        let lock = NSLock()
        var collected = [Int: PickedFile]()
        let group = DispatchGroup()
        for (index, provider) in providers.enumerated() {
            group.enter()
            provider.loadObject(ofClass: UIImage.self) { object, _ in
                if let image = object as? UIImage, let file = Self.encode(image, index: index) {
                    lock.lock()
                    collected[index] = file
                    lock.unlock()
                }
                group.leave()
            }
        }
        group.notify(queue: .main) {
            self.finish(collected.keys.sorted().compactMap { collected[$0] })
        }
    }
}
