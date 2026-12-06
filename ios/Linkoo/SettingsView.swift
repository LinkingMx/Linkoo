import SwiftUI

struct SettingsSheet: View {
    @ObservedObject var controller: WebController
    @StateObject private var model: SettingsModel
    @Environment(\.dismiss) private var dismiss

    init(controller: WebController) {
        self.controller = controller
        _model = StateObject(wrappedValue: SettingsModel(controller: controller))
    }

    var body: some View {
        NavigationStack {
            SettingsView(model: model, dismissSheet: { dismiss() })
                .navigationTitle("Ajustes")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Listo") { dismiss() }
                    }
                }
        }
        .tint(Color(Brand.ink))
    }
}

struct SettingsView: View {
    @ObservedObject var model: SettingsModel
    let dismissSheet: () -> Void
    @Environment(\.scenePhase) private var scenePhase
    @State private var confirmingServer = false
    @State private var confirmingWithdraw = false

    private let privacyURL = URL(string: "https://linking.com.mx/linkoo/privacidad")
    private let termsURL = URL(string: "https://linking.com.mx/linkoo/terminos")
    private let supportURL = URL(string: "mailto:hola@linking.com.mx")

    var body: some View {
        Form {
            if case .failed(let message) = model.phase {
                Section {
                    Text(message)
                    Button("Reintentar") { Task { await model.load() } }
                }
            }
            serverSection
            notificationsSection
            if model.quietLoaded { quietSection }
            privacySection
            aboutSection
        }
        .scrollContentBackground(.hidden)
        .background(Color(Brand.background))
        .overlay {
            if model.phase == .loading && model.aiConsent == nil && !model.quietLoaded {
                ProgressView("Cargando…")
                    .padding(20)
                    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12))
            }
        }
        .task { await model.load() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await model.refreshPermission() } }
        }
        .alert(
            "Algo salió mal",
            isPresented: Binding(
                get: { model.errorMessage != nil },
                set: { if !$0 { model.errorMessage = nil } }
            )
        ) {
            Button("Aceptar", role: .cancel) {}
        } message: {
            Text(model.errorMessage ?? "")
        }
    }

    private var serverSection: some View {
        Section("Servidor") {
            LabeledContent("Dirección") {
                Text(model.host)
                    .font(.system(.body, design: .monospaced))
                    .textSelection(.enabled)
                    .multilineTextAlignment(.trailing)
            }
            LabeledContent("Estado") {
                switch model.connection {
                case .checking:
                    ProgressView()
                case .online:
                    Label("Conectado", systemImage: "checkmark.circle.fill")
                        .foregroundStyle(.green)
                case .offline:
                    Label("Sin conexión", systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.orange)
                }
            }
            Button("Cambiar servidor", role: .destructive) { confirmingServer = true }
                .confirmationDialog(
                    "¿Cambiar de servidor?",
                    isPresented: $confirmingServer,
                    titleVisibility: .visible
                ) {
                    Button("Cambiar servidor", role: .destructive) {
                        dismissSheet()
                        model.changeServer()
                    }
                    Button("Cancelar", role: .cancel) {}
                } message: {
                    Text("Se cerrará tu sesión en este iPhone y volverás a la pantalla de conexión.")
                }
        }
    }

    @ViewBuilder
    private var notificationsSection: some View {
        Section {
            if !model.pushAvailable {
                Text("Las notificaciones no están configuradas en este servidor.")
                    .foregroundStyle(.secondary)
            } else {
                if model.denied {
                    Text("Las notificaciones de Linkoo están desactivadas en iOS. Actívalas en Ajustes > Notificaciones.")
                        .foregroundStyle(.secondary)
                    Button("Abrir Ajustes de iOS") { model.openSystemSettings() }
                }
                HStack {
                    Toggle("Notificaciones en este iPhone", isOn: Binding(
                        get: { model.pushOn },
                        set: { value in Task { await model.setPush(value) } }
                    ))
                    .disabled(model.pushBusy || model.denied)
                    if model.pushBusy { ProgressView() }
                }
                if model.pushOn {
                    Toggle("Vista previa del mensaje", isOn: Binding(
                        get: { model.preview },
                        set: { value in Task { await model.setPreview(value) } }
                    ))
                    Button {
                        Task { await model.sendTest() }
                    } label: {
                        HStack {
                            Text("Enviar notificación de prueba")
                            if model.testing { Spacer(); ProgressView() }
                        }
                    }
                    .disabled(model.testing)
                }
            }
        } header: {
            Text("Notificaciones")
        } footer: {
            VStack(alignment: .leading, spacing: 4) {
                if model.pushAvailable && !model.denied {
                    Text(model.pushOn
                        ? "Recibirás una notificación cuando Linkoo te necesite o termine algo."
                        : "Recibe una notificación cuando Linkoo te necesite o termine algo.")
                }
                if model.pushOn {
                    Text("Con la vista previa, el texto pasa por los servidores de Apple.")
                }
                if let message = model.testMessage { Text(message) }
            }
        }
    }

    private var quietSection: some View {
        Section {
            Toggle("Horas de silencio", isOn: Binding(
                get: { model.quietEnabled },
                set: { value in Task { await model.setQuietEnabled(value) } }
            ))
            DatePicker("Desde", selection: Binding(
                get: { model.quietStart },
                set: { value in Task { await model.setQuietStart(value) } }
            ), displayedComponents: .hourAndMinute)
            .disabled(!model.quietEnabled)
            DatePicker("Hasta", selection: Binding(
                get: { model.quietEnd },
                set: { value in Task { await model.setQuietEnd(value) } }
            ), displayedComponents: .hourAndMinute)
            .disabled(!model.quietEnabled)
        } footer: {
            Text("Durante las horas de silencio Linkoo no te envía notificaciones.")
        }
    }

    private var privacySection: some View {
        Section {
            if let consent = model.aiConsent {
                Toggle("Datos compartidos con el proveedor de IA", isOn: Binding(
                    get: { consent },
                    set: { value in
                        if value {
                            Task { await model.setAiConsent(true) }
                        } else {
                            confirmingWithdraw = true
                        }
                    }
                ))
                .disabled(model.saving)
                .confirmationDialog(
                    "¿Retirar el permiso?",
                    isPresented: $confirmingWithdraw,
                    titleVisibility: .visible
                ) {
                    Button("Retirar permiso", role: .destructive) {
                        Task { await model.setAiConsent(false) }
                    }
                    Button("Cancelar", role: .cancel) {}
                } message: {
                    Text("Linkoo dejará de enviar tus mensajes a tu proveedor de IA y el chat se detendrá hasta que des tu permiso de nuevo.")
                }
            }
            if let usage = model.usageData {
                Toggle("Compartir datos de uso", isOn: Binding(
                    get: { usage },
                    set: { value in Task { await model.setUsageData(value) } }
                ))
                .disabled(model.saving)
            }
            if let privacyURL { Link("Aviso de privacidad", destination: privacyURL) }
            if let termsURL { Link("Términos de uso", destination: termsURL) }
            NavigationLink("Eliminar mis datos") {
                DeleteDataView(model: model, dismissSheet: dismissSheet)
            }
            .foregroundStyle(.red)
        } header: {
            Text("Privacidad")
        } footer: {
            if let consent = model.aiConsent {
                Text(consent
                    ? "Permitiste que Linkoo envíe tus mensajes, archivos y lo que lee de las apps conectadas a tu proveedor de modelos de IA. Si lo retiras, el chat se detiene hasta que lo permitas de nuevo."
                    : "Linkoo no envía nada a un proveedor de IA y el chat está apagado hasta que des tu permiso.")
            }
        }
    }

    private var aboutSection: some View {
        Section("Acerca de") {
            LabeledContent("Versión", value: Self.version)
            LabeledContent("Linkoo", value: "by Nod")
            if let supportURL { Link("Soporte: hola@linking.com.mx", destination: supportURL) }
            NavigationLink("Licencias") { LicensesView() }
        }
    }

    private static var version: String {
        let info = Bundle.main.infoDictionary
        let short = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        return "\(short) (\(build))"
    }
}

struct DeleteDataView: View {
    @ObservedObject var model: SettingsModel
    let dismissSheet: () -> Void
    @State private var typed = ""
    @State private var confirming = false
    @FocusState private var focused: Bool

    private let word = "ELIMINAR"

    var body: some View {
        Form {
            Section {
                Text("Esto elimina de forma permanente tus conversaciones, tu memoria, tus accesos y tarjetas guardados, tus programaciones, tareas y notificaciones, y tus apps conectadas, canales de chat y conexiones de modelo.")
                Text("Esto no se puede deshacer. El servidor y esta app permanecen, vacíos, y empiezas la configuración de nuevo.")
                    .foregroundStyle(.secondary)
            }
            Section {
                TextField("Palabra de confirmación", text: $typed)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .focused($focused)
                    .disabled(model.saving)
            } footer: {
                Text("Escribe \(word) para confirmar que quieres eliminar todos tus datos.")
            }
            Section {
                Button(role: .destructive) {
                    confirming = true
                } label: {
                    HStack {
                        Text(model.saving ? "Eliminando…" : "Eliminar mis datos")
                        if model.saving { Spacer(); ProgressView() }
                    }
                }
                .disabled(model.saving || typed.trimmingCharacters(in: .whitespaces) != word)
                .confirmationDialog(
                    "¿Eliminar todos tus datos?",
                    isPresented: $confirming,
                    titleVisibility: .visible
                ) {
                    Button("Eliminar mis datos", role: .destructive) {
                        Task { _ = await model.deleteData() }
                    }
                    Button("Cancelar", role: .cancel) {}
                } message: {
                    Text("Esta acción no se puede deshacer.")
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color(Brand.background))
        .navigationTitle("Eliminar mis datos")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct LicensesView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Linkoo se basa en Nod, el agente personal de código abierto de n8n, con licencia Apache-2.0. Se conservan los avisos de licencia y atribución del proyecto original.")
                Text("Las llamadas de voz usan WebRTC, con licencia BSD de 3 cláusulas.")
                Text("Las fuentes Syne, Hanken Grotesk e IBM Plex Mono se distribuyen con licencia SIL Open Font License.")
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding()
        }
        .background(Color(Brand.background))
        .navigationTitle("Licencias")
        .navigationBarTitleDisplayMode(.inline)
    }
}
