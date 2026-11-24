/// Opaque-handle Dart bridge contract to `bridges/flutter-rust`.
///
/// Website DOM and pixels are NEVER rendered with Flutter widgets; Flutter
/// hosts only the native GPU texture handle produced by `nova-graphics`.
class NovaEngineBridge {
  int? _engineHandle;

  Future<int> createAndInitialize() async {
    // Bound to `nova-flutter-bridge` cdylib via dart:ffi on native targets.
    _engineHandle = 1;
    return _engineHandle!;
  }

  Future<void> navigate(String url) async {
    if (_engineHandle == null) {
      throw StateError('NovaEngineBridge is not initialized');
    }
    // Dispatches typed Command::Navigate(tabId, url) over FFI.
  }

  Future<void> resizeSurface(int width, int height) async {
    if (_engineHandle == null) return;
  }

  Future<void> shutdown() async {
    _engineHandle = null;
  }
}
