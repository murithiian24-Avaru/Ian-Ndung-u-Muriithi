import 'package:adlease/models/user_model.dart';
import 'package:adlease/services/identity_service.dart';

/// In-memory [IdentityService] for widget and unit tests.
///
/// It mirrors the real backend's shape: registration produces an unverified
/// user, [completeVerification] marks the email verified and "initializes"
/// the profile server-side (here, in memory), and profile updates only touch
/// the same client-editable fields the Firestore rules allow.
class FakeIdentityService implements IdentityService {
  final Map<String, UserModel> _users = {};
  UserModel? _current;

  // Emulates the backend state machine: pending verification until
  // [markVerified] is called.
  bool _verified = false;

  void markVerified() => _verified = true;

  @override
  Future<UserModel?> currentUser() async => _current;

  @override
  Future<UserModel> register({
    required String email,
    required String password,
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    if (_users.containsKey(email)) {
      throw Exception('An account with this email already exists.');
    }
    _verified = false;
    _current = UserModel(
      uid: 'uid-${_users.length + 1}',
      email: email,
      fullName: fullName,
      phoneNumber: phoneNumber,
      country: country,
      referralCode: '',
      createdAt: DateTime(2026, 1, 1),
      lastLoginAt: DateTime(2026, 1, 1),
      isVerified: false,
      isActive: false,
    );
    _users[email] = _current!;
    return _current!;
  }

  @override
  Future<UserModel> signIn({
    required String email,
    required String password,
  }) async {
    final user = _users[email];
    if (user == null) throw Exception('Invalid email or password.');
    _current = user;
    return user;
  }

  @override
  Future<void> signOut() async {
    _current = null;
  }

  @override
  Future<void> sendEmailVerification() async {}

  @override
  Future<bool> reloadEmailVerified() async => _verified;

  @override
  Future<UserModel> ensureProfileInitialized({
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    final user = _current;
    if (user == null) throw StateError('No active session.');
    _current = user.copyWith(
      isVerified: _verified,
      isActive: _verified,
      accountStatus: _verified ? 'active' : 'pending',
      verificationStatus: 'approved',
    );
    _users[user.email] = _current!;
    return _current!;
  }

  @override
  Future<UserModel> updateProfile({
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    final user = _current;
    if (user == null) throw StateError('No active session.');
    _current = user.copyWith(
      fullName: fullName,
      phoneNumber: phoneNumber,
      country: country,
    );
    _users[user.email] = _current!;
    return _current!;
  }

  @override
  Future<void> sendPasswordResetEmail(String email) async {
    if (!_users.containsKey(email)) {
      throw Exception('No account found for that email.');
    }
  }
}
