import 'package:flutter/foundation.dart';
import 'package:adlease/config/firebase_config.dart';
import 'package:adlease/models/user_model.dart';
import 'package:adlease/services/firebase_identity_service.dart';
import 'package:adlease/services/identity_service.dart';
import 'package:adlease/services/storage_service.dart';

class AuthProvider extends ChangeNotifier {
  // When an identity service is injected, that backend owns initialization:
  // the Firebase bootstrap is only needed for the default Firebase service.
  AuthProvider({IdentityService? identity})
    : _identity = identity ?? FirebaseIdentityService(),
      _ownsFirebaseInit = identity == null;

  final IdentityService _identity;
  final bool _ownsFirebaseInit;
  UserModel? _user;
  Map<String, String>? _pendingProfile;
  bool _isLoading = false;
  bool _backendReady = false;
  String? _error;

  UserModel? get user => _user;
  bool get isLoading => _isLoading;
  bool get isAuthenticated => _user != null;
  bool get backendReady => _backendReady;
  String? get error => _error;

  /// Signed in but email not yet verified: the app must hold the user on the
  /// verification gate instead of the main shell.
  bool get needsEmailVerification => _user != null && !_user!.isVerified;

  // The legacy implementation stored accounts, including SHA-256 password
  // hashes, in SharedPreferences. Those keys are removed on startup so no
  // credential material survives on the device.
  static const _legacyKeys = ['adlease_users', 'adlease_current_user'];

  Future<void> checkAuthState() async {
    _isLoading = true;
    notifyListeners();
    try {
      _backendReady = _ownsFirebaseInit
          ? await AdLeaseFirebase.ensureInitialized()
          : true;
      await _purgeLegacyAuth();
      if (_backendReady) {
        _user = await _identity.currentUser();
      }
    } catch (_) {
      _user = null;
    }
    _isLoading = false;
    notifyListeners();
  }

  Future<void> _purgeLegacyAuth() async {
    try {
      final storage = StorageService();
      for (final key in _legacyKeys) {
        await storage.remove(key);
      }
    } catch (_) {
      // Purging is best-effort; failure never blocks startup.
    }
  }

  Future<bool> signUp({
    required String email,
    required String password,
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _user = await _identity.register(
        email: email,
        password: password,
        fullName: fullName,
        phoneNumber: phoneNumber,
        country: country,
      );
      _pendingProfile = {
        'fullName': fullName,
        'phoneNumber': phoneNumber,
        'country': country,
      };
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> signIn({required String email, required String password}) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _user = await _identity.signIn(email: email, password: password);
      _pendingProfile = null;
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  /// Called from the verification gate once the user reports having clicked
  /// the link. Reloads the account, and when verified initializes the
  /// server-side profile through the backend callable.
  Future<bool> completeVerification() async {
    if (_user == null) return false;
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      final verified = await _identity.reloadEmailVerified();
      if (!verified) {
        _error = 'Email is not verified yet. Open the link we sent you.';
        _isLoading = false;
        notifyListeners();
        return false;
      }
      final profile =
          _pendingProfile ??
          {
            'fullName': _user!.fullName,
            'phoneNumber': _user!.phoneNumber,
            'country': _user!.country,
          };
      _user = await _identity.ensureProfileInitialized(
        fullName: profile['fullName'] ?? '',
        phoneNumber: profile['phoneNumber'] ?? '',
        country: profile['country'] ?? '',
      );
      _pendingProfile = null;
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> resendVerification() async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      await _identity.sendEmailVerification();
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> resetPassword(String email) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      await _identity.sendPasswordResetEmail(email);
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> signOut() async {
    try {
      await _identity.signOut();
    } catch (_) {
      // A failed remote sign-out still clears the local session state.
    }
    _user = null;
    _pendingProfile = null;
    notifyListeners();
  }

  Future<void> updateUser({
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    _user = await _identity.updateProfile(
      fullName: fullName,
      phoneNumber: phoneNumber,
      country: country,
    );
    notifyListeners();
  }

  void clearError() {
    _error = null;
    notifyListeners();
  }
}
