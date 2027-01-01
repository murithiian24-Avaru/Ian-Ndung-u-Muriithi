import 'package:adlease/models/user_model.dart';

/// Contract for the identity backend that owns authentication and the user
/// profile.
///
/// The only production implementation is [FirebaseIdentityService]. The app
/// must never trust locally stored identity state: sign-in, verification and
/// profile data all come from this service, backed by Firebase Auth, Cloud
/// Functions and Firestore rules.
abstract class IdentityService {
  /// Currently signed-in identity, or null when there is no live session.
  /// Implementations reload the server-side state where possible so a revoked
  /// or disabled account does not survive on a cached client record.
  Future<UserModel?> currentUser();

  /// Creates a new account and sends the verification email.
  ///
  /// The returned user is unverified: protected functionality must stay
  /// locked until [reloadEmailVerified] reports true and the backend profile
  /// has been initialized through [ensureProfileInitialized].
  Future<UserModel> register({
    required String email,
    required String password,
    required String fullName,
    required String phoneNumber,
    required String country,
  });

  /// Authenticates an existing account against the identity provider.
  /// Disabled or suspended accounts are rejected here, not only on the server.
  Future<UserModel> signIn({required String email, required String password});

  /// Ends the live session so it cannot be reused silently.
  Future<void> signOut();

  /// Sends (or re-sends) the account verification email.
  Future<void> sendEmailVerification();

  /// Reloads the account and reports whether the email is verified now.
  Future<bool> reloadEmailVerified();

  /// Creates or fetches the server-side profile for the signed-in user.
  /// Requires a verified email; throws when the account is suspended,
  /// disabled or otherwise rejected by the backend.
  Future<UserModel> ensureProfileInitialized({
    required String fullName,
    required String phoneNumber,
    required String country,
  });

  /// Updates the profile through the trusted backend path. Fields the backend
  /// does not allow a client to change (status, verification, balances) can
  /// never be written by this call.
  Future<UserModel> updateProfile({
    required String fullName,
    required String phoneNumber,
    required String country,
  });

  /// Sends a password reset email through the identity provider.
  Future<void> sendPasswordResetEmail(String email);
}
