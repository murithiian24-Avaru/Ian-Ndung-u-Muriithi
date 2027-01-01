import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:adlease/config/theme.dart';
import 'package:adlease/models/ad_model.dart';
import 'package:adlease/providers/auth_provider.dart';
import 'package:adlease/providers/ad_provider.dart';
import 'package:adlease/widgets/gradient_button.dart';

/// A plain advertisement viewer.
///
/// Watching an ad is free and voluntary and is never rewarded: no money,
/// credit, balance or purchase progress is earned. That is a fixed product
/// decision (see lib/config/features.dart), not a temporary limitation.
class WatchAdScreen extends StatefulWidget {
  const WatchAdScreen({super.key});

  @override
  State<WatchAdScreen> createState() => _WatchAdScreenState();
}

class _WatchAdScreenState extends State<WatchAdScreen>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  // The specific sponsored ad being watched, passed as a route argument from
  // the ads catalogue. When absent the screen still works, but no impression
  // is recorded for a campaign that was never selected.
  AdModel? _ad;
  int get _adDuration => _ad?.durationSeconds ?? 60;
  int _secondsRemaining = 60;
  bool _isPlaying = false;
  bool _isCompleted = false;
  Timer? _timer;
  late AnimationController _pulseController;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1500),
    )..repeat(reverse: true);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final args = ModalRoute.of(context)?.settings.arguments;
    if (args is AdModel && _ad == null) {
      _ad = args;
      _secondsRemaining = _adDuration;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _pulseController.dispose();
    super.dispose();
  }

  // If the app leaves the foreground mid-ad, stop and reset the ad so the
  // "viewed" record is only written for an ad that was actually watched.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final leftForeground =
        state == AppLifecycleState.paused || state == AppLifecycleState.hidden;
    if (_isPlaying && leftForeground) {
      _timer?.cancel();
      setState(() {
        _isPlaying = false;
        _secondsRemaining = _adDuration;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'The ad was stopped because you left the app. Start it again to watch it fully.',
          ),
        ),
      );
    }
  }

  void _startAd() {
    setState(() {
      _isPlaying = true;
      _secondsRemaining = _adDuration;
    });

    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_secondsRemaining > 0) {
        setState(() {
          _secondsRemaining--;
        });
      } else {
        timer.cancel();
        _finishAd();
      }
    });
  }

  Future<void> _finishAd() async {
    final user = context.read<AuthProvider>().user;
    final ad = _ad;
    if (user != null && ad != null) {
      // Records a "this ad was fully viewed" impression. With the backend live
      // the record is written server-side; otherwise it stays a local view
      // history entry. No reward is attached to a view.
      await context.read<AdProvider>().recordAdView(
        userId: user.uid,
        adId: ad.id,
        completedFully: true,
        deviceId: user.deviceId,
      );
    }
    if (mounted) {
      setState(() {
        _isCompleted = true;
        _isPlaying = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Sponsored Ad',
          style: GoogleFonts.poppins(fontWeight: FontWeight.w600),
        ),
        leading: IconButton(
          icon: const Icon(Icons.close),
          tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
          onPressed: () {
            if (_isPlaying) {
              _showExitDialog();
            } else {
              Navigator.pop(context);
            }
          },
        ),
      ),
      body: SafeArea(
        // Centred as before when it fits; scrolls on small screens or with a
        // large system font instead of overflowing.
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: BoxConstraints(
                minHeight: (constraints.maxHeight - 48).clamp(
                  0,
                  double.infinity,
                ),
              ),
              child: _isCompleted
                  ? _buildCompletedView()
                  : _isPlaying
                  ? _buildPlayingView()
                  : _buildStartView(),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildStartView() {
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        AnimatedBuilder(
          animation: _pulseController,
          builder: (_, child) {
            return Transform.scale(
              scale: 1.0 + _pulseController.value * 0.1,
              child: child,
            );
          },
          child: Container(
            width: 140,
            height: 140,
            decoration: BoxDecoration(
              gradient: AdLeaseTheme.primaryGradient,
              shape: BoxShape.circle,
              boxShadow: [
                BoxShadow(
                  color: AdLeaseTheme.primaryBlue.withValues(alpha: 0.3),
                  blurRadius: 20,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            child: const Icon(
              Icons.play_arrow_rounded,
              size: 80,
              color: Colors.white,
            ),
          ),
        ),
        const SizedBox(height: 40),
        Text(
          _ad?.title ?? 'Ready to Watch?',
          textAlign: TextAlign.center,
          style: GoogleFonts.poppins(fontSize: 28, fontWeight: FontWeight.bold),
        ),
        if (_ad != null) ...[
          const SizedBox(height: 4),
          Text(
            'by ${_ad!.advertiserName}',
            style: GoogleFonts.poppins(fontSize: 14, color: Colors.grey),
          ),
        ],
        const SizedBox(height: 8),
        Text(
          'This is a sponsored advertisement. Watching it is voluntary and does not pay or reward you.',
          textAlign: TextAlign.center,
          style: GoogleFonts.poppins(fontSize: 16, color: Colors.grey),
        ),
        const SizedBox(height: 40),
        GradientButton(
          text: 'Start Watching',
          icon: Icons.play_arrow,
          onPressed: _startAd,
        ),
      ],
    );
  }

  Widget _buildPlayingView() {
    final progress = (_adDuration - _secondsRemaining) / _adDuration;
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Container(
          width: double.infinity,
          height: 250,
          decoration: BoxDecoration(
            color: Colors.black87,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Stack(
            alignment: Alignment.center,
            children: [
              Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.smart_display,
                    size: 60,
                    color: Colors.white.withValues(alpha: 0.5),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Advertisement Playing...',
                    style: GoogleFonts.poppins(
                      color: Colors.white.withValues(alpha: 0.7),
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
              Positioned(
                top: 12,
                right: 12,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    '${_secondsRemaining}s',
                    style: GoogleFonts.poppins(
                      color: Colors.white,
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: LinearProgressIndicator(
            value: progress,
            minHeight: 8,
            backgroundColor: AdLeaseTheme.primaryBlue.withValues(alpha: 0.1),
            valueColor: const AlwaysStoppedAnimation(AdLeaseTheme.primaryBlue),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          '${(progress * 100).toStringAsFixed(0)}% complete',
          style: GoogleFonts.poppins(fontSize: 14, color: Colors.grey),
        ),
        const SizedBox(height: 8),
        Text(
          'Do not leave this screen',
          style: GoogleFonts.poppins(
            fontSize: 12,
            color: AdLeaseTheme.warningOrange,
            fontWeight: FontWeight.w500,
          ),
        ),
      ],
    );
  }

  Widget _buildCompletedView() {
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Container(
          width: 120,
          height: 120,
          decoration: BoxDecoration(
            color: AdLeaseTheme.successGreen.withValues(alpha: 0.1),
            shape: BoxShape.circle,
          ),
          child: const Icon(
            Icons.check_circle,
            size: 80,
            color: AdLeaseTheme.successGreen,
          ),
        ),
        const SizedBox(height: 32),
        Text(
          'Thanks for watching',
          style: GoogleFonts.poppins(fontSize: 28, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 8),
        Text(
          'The ad was recorded as viewed. No payment or reward is attached to viewing ads.',
          textAlign: TextAlign.center,
          style: GoogleFonts.poppins(fontSize: 16, color: Colors.grey),
        ),
        const SizedBox(height: 40),
        GradientButton(text: 'Done', onPressed: () => Navigator.pop(context)),
      ],
    );
  }

  void _showExitDialog() {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(
          'Leave Ad?',
          style: GoogleFonts.poppins(fontWeight: FontWeight.w600),
        ),
        content: Text(
          'If you leave now, this view will not be recorded.',
          style: GoogleFonts.poppins(),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Stay'),
          ),
          TextButton(
            onPressed: () {
              _timer?.cancel();
              Navigator.pop(context);
              Navigator.pop(context);
            },
            child: const Text(
              'Leave',
              style: TextStyle(color: AdLeaseTheme.errorRed),
            ),
          ),
        ],
      ),
    );
  }
}
