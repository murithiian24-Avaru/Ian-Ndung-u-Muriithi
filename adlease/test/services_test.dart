// Tests for the audit fixes on branch fix/adlease-audit-safe-fixes.
// Run with: flutter test
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:adlease/providers/auth_provider.dart';
import 'package:adlease/services/ad_service.dart';
import 'package:adlease/services/wallet_service.dart';

import 'helpers/fake_identity_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('WalletService.requestWithdrawal (finding C5)', () {
    test('deducts the requested amount from the balance', () async {
      final wallet = WalletService();
      await wallet.addEarning('u1', 10, 'test earning');

      await wallet.requestWithdrawal(
        userId: 'u1',
        amount: 6,
        paymentMethod: 'M-Pesa',
        paymentDetails: '0700000000',
      );

      final after = await wallet.getWallet('u1');
      expect(after.balance, 4);
    });

    test('rejects a second withdrawal of the same balance', () async {
      final wallet = WalletService();
      await wallet.addEarning('u1', 10, 'test earning');

      await wallet.requestWithdrawal(
        userId: 'u1',
        amount: 10,
        paymentMethod: 'M-Pesa',
        paymentDetails: '0700000000',
      );

      expect(
        () => wallet.requestWithdrawal(
          userId: 'u1',
          amount: 10,
          paymentMethod: 'M-Pesa',
          paymentDetails: '0700000000',
        ),
        throwsA(isA<Exception>()),
      );
    });

    test('rejects zero or negative amounts', () async {
      final wallet = WalletService();
      await wallet.addEarning('u1', 10, 'test earning');
      expect(
        () => wallet.requestWithdrawal(
          userId: 'u1',
          amount: 0,
          paymentMethod: 'M-Pesa',
          paymentDetails: '0700000000',
        ),
        throwsA(isA<Exception>()),
      );
    });
  });

  group('AdService.recordAdView daily limit (finding H4)', () {
    test('allows maxAdsPerDay completed views, then refuses more', () async {
      final ads = AdService();
      for (var i = 0; i < AdService.maxAdsPerDay; i++) {
        await ads.recordAdView(
          userId: 'u1',
          adId: 'ad$i',
          completedFully: true,
          deviceId: '',
        );
      }
      expect(await ads.getAdsWatchedToday('u1'), AdService.maxAdsPerDay);
      expect(
        () => ads.recordAdView(
          userId: 'u1',
          adId: 'extra',
          completedFully: true,
          deviceId: '',
        ),
        throwsA(isA<StateError>()),
      );
    });

    test('the limit is per user', () async {
      final ads = AdService();
      for (var i = 0; i < AdService.maxAdsPerDay; i++) {
        await ads.recordAdView(
          userId: 'u1',
          adId: 'ad$i',
          completedFully: true,
          deviceId: '',
        );
      }
      expect(await ads.canWatchAd('u2'), isTrue);
    });
  });

  group('AuthProvider with identity service (findings H1, H2)', () {
    test('a fresh session is not authenticated', () {
      final auth = AuthProvider(identity: FakeIdentityService());
      expect(auth.isAuthenticated, isFalse);
      expect(auth.needsEmailVerification, isFalse);
    });

    test('registration holds the user on the verification gate', () async {
      final auth = AuthProvider(identity: FakeIdentityService());
      final ok = await auth.signUp(
        email: 'new@example.com',
        password: 'Password123!',
        fullName: 'New User',
        phoneNumber: '+254700000000',
        country: 'Kenya',
      );
      expect(ok, isTrue);
      expect(auth.isAuthenticated, isTrue);
      expect(auth.needsEmailVerification, isTrue);
    });

    test('verification completes through the backend profile step', () async {
      final identity = FakeIdentityService();
      final auth = AuthProvider(identity: identity);
      await auth.signUp(
        email: 'new@example.com',
        password: 'Password123!',
        fullName: 'New User',
        phoneNumber: '+254700000000',
        country: 'Kenya',
      );
      identity.markVerified();
      expect(await auth.completeVerification(), isTrue);
      expect(auth.needsEmailVerification, isFalse);
      expect(auth.user!.isActive, isTrue);
    });

    test('a failed sign-in reports an error without a session', () async {
      final auth = AuthProvider(identity: FakeIdentityService());
      final ok = await auth.signIn(
        email: 'nobody@example.com',
        password: 'wrong',
      );
      expect(ok, isFalse);
      expect(auth.isAuthenticated, isFalse);
      expect(auth.error, isNotEmpty);
    });
  });
}
