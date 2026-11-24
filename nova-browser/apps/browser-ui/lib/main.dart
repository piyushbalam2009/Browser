import 'package:flutter/material.dart';
import 'platform/engine_bridge.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const NovaBrowserApp());
}

class NovaBrowserApp extends StatelessWidget {
  const NovaBrowserApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Nova Browser',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0F4C81),
          brightness: Brightness.light,
        ),
        useMaterial3: true,
      ),
      home: const NovaShellScreen(),
    );
  }
}

class NovaShellScreen extends StatefulWidget {
  const NovaShellScreen({super.key});

  @override
  State<NovaShellScreen> createState() => _NovaShellScreenState();
}

class _NovaShellScreenState extends State<NovaShellScreen> {
  final NovaEngineBridge _bridge = NovaEngineBridge();
  final TextEditingController _urlController =
      TextEditingController(text: 'https://example.com');
  String _status = 'Initializing Nova Engine...';

  @override
  void initState() {
    super.initState();
    _initEngine();
  }

  Future<void> _initEngine() async {
    final handle = await _bridge.createAndInitialize();
    if (!mounted) return;
    setState(() {
      _status = 'Engine handle #$handle ready · Zero persistent history';
    });
  }

  @override
  void dispose() {
    _bridge.shutdown();
    _urlController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: SizedBox(
          height: 40,
          child: TextField(
            controller: _urlController,
            decoration: const InputDecoration(
              border: OutlineInputBorder(),
              contentPadding: EdgeInsets.symmetric(horizontal: 12),
              hintText: 'Enter URL (HTTPS)',
            ),
            onSubmitted: (url) => _bridge.navigate(url),
          ),
        ),
      ),
      body: Center(
        child: Text(_status),
      ),
    );
  }
}
