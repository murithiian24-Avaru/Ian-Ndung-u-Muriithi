import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:adlease/config/routes.dart';
import 'package:adlease/config/theme.dart';
import 'package:adlease/providers/auth_provider.dart';
import 'package:adlease/widgets/gradient_button.dart';

/// Email-verification gate.
///
/// The backend refuses protected functionality until the account's email is
/// verified server-side, so after registration (or signing in to an
/// unverified account) the user lands here instead of the main shell.
class VerifyEmailScreen extends StatelessWidget {
  const VerifyEmailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final email = auth.user?.email ?? '';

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
                  color: AdLeaseTheme.primaryBlue.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.mark_email_read_outlined,
                  size: 50,
                  color: AdLeaseTheme.primaryBlue,
                ),
              ),
              const SizedBox(height: 32),
              Text(
                'Verify your email',
                style: GoogleFonts.poppins(
                  fontSize: 26,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'We sent a verification link to\n$email\n\nOpen the link, then come back and continue.',
                textAlign: TextAlign.center,
                style: GoogleFonts.poppins(fontSize: 15, color: Colors.grey),
              ),
              const SizedBox(height: 40),
              GradientButton(
                text: 'I have verified my email',
                icon: Icons.check_circle_outline,
                isLoading: auth.isLoading,
                onPressed: auth.isLoading
                    ? null
                    : () async {
                        final done = await auth.completeVerification();
                        if (done && context.mounted) {
                          Navigator.pushNamedAndRemoveUntil(
                            context,
                            AppRoutes.main,
                            (route) => false,
                          );
                        } else if (context.mounted && auth.error != null) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(auth.error!),
                              backgroundColor: AdLeaseTheme.errorRed,
                            ),
                          );
                        }
                      },
              ),
              const SizedBox(height: 16),
              TextButton(
                onPressed: auth.isLoading
                    ? null
                    : () async {
                        final sent = await auth.resendVerification();
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                sent
                                    ? 'Verification email sent again.'
                                    : auth.error ?? 'Could not resend email.',
                              ),
                              backgroundColor: sent
                                  ? AdLeaseTheme.successGreen
                                  : AdLeaseTheme.errorRed,
                            ),
                          );
                        }
                      },
                child: Text(
                  'Resend verification email',
                  style: GoogleFonts.poppins(
                    color: AdLeaseTheme.primaryBlue,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              TextButton(
                onPressed: () async {
                  await auth.signOut();
                  if (context.mounted) {
                    Navigator.pushNamedAndRemoveUntil(
                      context,
                      AppRoutes.welcome,
                      (route) => false,
                    );
                  }
                },
                child: Text(
                  'Sign out',
                  style: GoogleFonts.poppins(color: Colors.grey, fontSize: 13),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
