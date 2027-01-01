import 'package:cloud_functions/cloud_functions.dart';

/// Client for the commercial intake surfaces: early-access waitlist and
/// advertiser/partner enquiries. All writes go through Cloud Functions so the
/// collections stay server-only (Firestore denies direct client access).
class GrowthService {
  GrowthService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<String> _call(String name, Map<String, dynamic> payload) async {
    try {
      final result = await _functions.httpsCallable(name).call(payload);
      final data = result.data;
      if (data is Map && data['status'] is String) {
        return data['status'] as String;
      }
      return 'received';
    } on FirebaseFunctionsException catch (e) {
      throw Exception(_functionsMessage(e));
    }
  }

  Future<String> joinWaitlist({
    required String fullName,
    required String email,
    required String interest,
    String? phoneNumber,
  }) =>
      _call('joinWaitlist', <String, dynamic>{
        'fullName': fullName,
        'email': email,
        'interest': interest,
        if (phoneNumber != null && phoneNumber.isNotEmpty)
          'phoneNumber': phoneNumber,
      });

  Future<String> submitAdvertiserEnquiry({
    required String companyName,
    required String contactName,
    required String email,
    String? phoneNumber,
    String? notes,
  }) =>
      _call('submitAdvertiserEnquiry', <String, dynamic>{
        'companyName': companyName,
        'contactName': contactName,
        'email': email,
        if (phoneNumber != null && phoneNumber.isNotEmpty)
          'phoneNumber': phoneNumber,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      });

  Future<String> submitPartnerEnquiry({
    required String companyName,
    required String contactName,
    required String email,
    required String partnershipType,
    String? phoneNumber,
    String? notes,
  }) =>
      _call('submitPartnerEnquiry', <String, dynamic>{
        'companyName': companyName,
        'contactName': contactName,
        'email': email,
        'partnershipType': partnershipType,
        if (phoneNumber != null && phoneNumber.isNotEmpty)
          'phoneNumber': phoneNumber,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      });

  String _functionsMessage(FirebaseFunctionsException e) {
    switch (e.code) {
      case 'unauthenticated':
        return 'Your session is no longer valid. Please sign in again.';
      case 'invalid-argument':
      case 'failed-precondition':
        return e.message ?? 'Please check the details and try again.';
      case 'resource-exhausted':
        return 'Too many requests. Please try again later.';
      default:
        return 'The service is unavailable right now. Please try again.';
    }
  }
}
