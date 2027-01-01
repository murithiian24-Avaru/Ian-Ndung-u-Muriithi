import 'package:flutter/material.dart';
import 'package:adlease/config/features.dart';
import 'package:adlease/screens/splash/splash_screen.dart';
import 'package:adlease/screens/auth/welcome_screen.dart';
import 'package:adlease/screens/auth/login_screen.dart';
import 'package:adlease/screens/auth/register_screen.dart';
import 'package:adlease/screens/auth/forgot_password_screen.dart';
import 'package:adlease/screens/auth/verify_email_screen.dart';
import 'package:adlease/screens/auth/backend_unavailable_screen.dart';
import 'package:adlease/screens/home/main_navigation.dart';
import 'package:adlease/screens/ads/watch_ad_screen.dart';
import 'package:adlease/screens/ownership/select_phone_screen.dart';
import 'package:adlease/screens/profile/edit_profile_screen.dart';
import 'package:adlease/screens/wallet/withdrawal_screen.dart';
import 'package:adlease/screens/referral/referral_screen.dart';
import 'package:adlease/screens/growth/waitlist_screen.dart';
import 'package:adlease/screens/growth/business_enquiry_screen.dart';

class AppRoutes {
  static const String splash = '/';
  static const String welcome = '/welcome';
  static const String login = '/login';
  static const String register = '/register';
  static const String forgotPassword = '/forgot-password';
  static const String verifyEmail = '/verify-email';
  static const String backendUnavailable = '/backend-unavailable';
  static const String main = '/main';
  static const String watchAd = '/watch-ad';
  static const String selectPhone = '/select-phone';
  static const String editProfile = '/edit-profile';
  static const String withdrawal = '/withdrawal';
  static const String referral = '/referral';
  static const String waitlist = '/waitlist';
  static const String advertiserEnquiry = '/advertiser-enquiry';
  static const String partnerEnquiry = '/partner-enquiry';

  static Map<String, WidgetBuilder> get routes => {
    splash: (_) => const SplashScreen(),
    welcome: (_) => const WelcomeScreen(),
    login: (_) => const LoginScreen(),
    register: (_) => const RegisterScreen(),
    forgotPassword: (_) => const ForgotPasswordScreen(),
    verifyEmail: (_) => const VerifyEmailScreen(),
    backendUnavailable: (_) => const BackendUnavailableScreen(),
    main: (_) => const MainNavigation(),
    watchAd: (_) => const WatchAdScreen(),
    editProfile: (_) => const EditProfileScreen(),
    // Hidden until a secure payout system exists (AppFeatures).
    if (AppFeatures.withdrawalsEnabled)
      withdrawal: (_) => const WithdrawalScreen(),
    // Ownership credit and the referral programme are disabled product
    // features (AppFeatures): their routes stay registered only when enabled.
    if (AppFeatures.ownershipEnabled)
      selectPhone: (_) => const SelectPhoneScreen(),
    if (AppFeatures.referralEnabled) referral: (_) => const ReferralScreen(),
    waitlist: (_) => const WaitlistScreen(),
    advertiserEnquiry: (_) =>
        const BusinessEnquiryScreen(kind: BusinessEnquiryKind.advertiser),
    partnerEnquiry: (_) =>
        const BusinessEnquiryScreen(kind: BusinessEnquiryKind.partner),
  };
}
