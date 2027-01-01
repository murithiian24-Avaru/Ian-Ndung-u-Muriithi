import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:adlease/config/routes.dart';
import 'package:adlease/config/theme.dart';
import 'package:adlease/providers/auth_provider.dart';
import 'package:adlease/widgets/gradient_button.dart';

/// Shown when the app has no Firebase configuration (no google-services.json /
/// GoogleService-Info.plist and the emulator flag was not passed).
///
/// Authentication requires the real backend, so instead of silently falling
/// back to local accounts the app honestly reports that the service is not
/// configured for this build.
class BackendUnavailableScreen extends StatelessWidget {
  const BackendUnavailableScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.read<AuthProvider>();
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 100,
                height: 100,
                decoration: BoxDecoration(
                  color: AdLeaseTheme.warningOrange.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.cloud_off_outlined,
                  size: 50,
                  color: AdLeaseTheme.warningOrange,
                ),
              ),
              const SizedBox(height: 32),
              Text(
                'Service not configured',
                style: GoogleFonts.poppins(
                  fontSize: 26,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'This build has no backend configuration, so sign-in is unavailable. If you are testing, run with --dart-define=ADLEASE_FIREBASE_EMULATOR=true.',
                textAlign: TextAlign.center,
                style: GoogleFonts.poppins(fontSize: 15, color: Colors.grey),
              ),
              const SizedBox(height: 40),
              GradientButton(
                text: 'Retry',
                icon: Icons.refresh,
                onPressed: () async {
                  await auth.checkAuthState();
                  if (context.mounted && auth.backendReady) {
                    Navigator.pushNamedAndRemoveUntil(
                      context,
                      AppRoutes.splash,
                      (route) => false,
                    );
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}
