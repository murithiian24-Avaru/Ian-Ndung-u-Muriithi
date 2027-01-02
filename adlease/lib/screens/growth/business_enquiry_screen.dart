import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:adlease/config/theme.dart';
import 'package:adlease/services/growth_service.dart';

/// Commercial enquiry form used for both advertisers and partners. The copy is
/// informational only — campaigns are launched from the admin console after a
/// human review; nothing here creates ads or commits anyone to spend.
enum BusinessEnquiryKind { advertiser, partner }

class BusinessEnquiryScreen extends StatefulWidget {
  const BusinessEnquiryScreen({super.key, required this.kind});

  final BusinessEnquiryKind kind;

  @override
  State<BusinessEnquiryScreen> createState() => _BusinessEnquiryScreenState();
}

class _BusinessEnquiryScreenState extends State<BusinessEnquiryScreen> {
  final _formKey = GlobalKey<FormState>();
  final _companyController = TextEditingController();
  final _contactController = TextEditingController();
  final _emailController = TextEditingController();
  final _phoneController = TextEditingController();
  final _notesController = TextEditingController();
  late final GrowthService _growth = GrowthService();
  String _partnershipType = 'device_financing';
  bool _submitting = false;
  bool _done = false;

  bool get _isAdvertiser => widget.kind == BusinessEnquiryKind.advertiser;

  // Values must match PARTNERSHIP_TYPES in functions/src/growth.ts.
  static const _partnershipTypes = <String, String>{
    'device_financing': 'Device financing',
    'distribution': 'Distribution / retail',
    'content': 'Content partnership',
    'other': 'Other',
  };

  String get _title =>
      _isAdvertiser ? 'Advertise with AdLease' : 'Partner with Avaru';

  String get _intro => _isAdvertiser
      ? 'AdLease runs non-incentivized video and display campaigns to verified '
            'users. Every creative is reviewed by our team before it runs, '
            'schedules are set per campaign, and you receive impression '
            'reporting. Send an enquiry and our team will contact you to '
            'set up your first campaign.'
      : 'Avaru is exploring partnerships in device financing, retail '
            'distribution and telecom bundling. Tell us about your organization '
            'and how you would like to work together — our team will follow up.';

  @override
  void dispose() {
    _companyController.dispose();
    _contactController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      if (_isAdvertiser) {
        await _growth.submitAdvertiserEnquiry(
          companyName: _companyController.text.trim(),
          contactName: _contactController.text.trim(),
          email: _emailController.text.trim(),
          phoneNumber: _phoneController.text.trim(),
          notes: _notesController.text.trim(),
        );
      } else {
        await _growth.submitPartnerEnquiry(
          companyName: _companyController.text.trim(),
          contactName: _contactController.text.trim(),
          email: _emailController.text.trim(),
          partnershipType: _partnershipType,
          phoneNumber: _phoneController.text.trim(),
          notes: _notesController.text.trim(),
        );
      }
      if (mounted) setState(() => _done = true);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('$e'), backgroundColor: AdLeaseTheme.errorRed),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_title)),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: _done ? _buildConfirmation() : _buildForm(),
      ),
    );
  }

  Widget _buildConfirmation() {
    return Column(
      children: [
        const SizedBox(height: 60),
        const Icon(
          Icons.check_circle,
          color: AdLeaseTheme.successGreen,
          size: 72,
        ),
        const SizedBox(height: 20),
        Text(
          'Enquiry received',
          style: GoogleFonts.poppins(fontSize: 20, fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 12),
        Text(
          'Our team will review your enquiry and respond to the email '
          'address you provided.',
          style: GoogleFonts.poppins(color: Colors.grey),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 32),
        ElevatedButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Done'),
        ),
      ],
    );
  }

  Widget _buildForm() {
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            _title,
            style: GoogleFonts.poppins(
              fontSize: 22,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          Text(_intro, style: GoogleFonts.poppins(color: Colors.grey)),
          const SizedBox(height: 24),
          TextFormField(
            controller: _companyController,
            decoration: InputDecoration(
              labelText: _isAdvertiser ? 'Company name' : 'Organization name',
              prefixIcon: const Icon(Icons.business),
            ),
            validator: (v) =>
                v == null || v.trim().isEmpty ? 'Enter the name' : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _contactController,
            decoration: const InputDecoration(
              labelText: 'Contact person',
              prefixIcon: Icon(Icons.person),
            ),
            validator: (v) =>
                v == null || v.trim().isEmpty ? 'Enter a contact name' : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _emailController,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'Work email',
              prefixIcon: Icon(Icons.email),
            ),
            validator: (v) {
              if (v == null || !v.contains('@')) return 'Enter a valid email';
              return null;
            },
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _phoneController,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(
              labelText: 'Phone (optional)',
              prefixIcon: Icon(Icons.phone),
            ),
          ),
          if (!_isAdvertiser) ...[
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              initialValue: _partnershipType,
              decoration: const InputDecoration(
                labelText: 'Partnership type',
                prefixIcon: Icon(Icons.handshake),
              ),
              items: _partnershipTypes.entries
                  .map(
                    (e) => DropdownMenuItem(value: e.key, child: Text(e.value)),
                  )
                  .toList(),
              onChanged: (v) => setState(() => _partnershipType = v!),
            ),
          ],
          const SizedBox(height: 16),
          TextFormField(
            controller: _notesController,
            maxLines: 4,
            decoration: InputDecoration(
              labelText: _isAdvertiser
                  ? 'What would you like to advertise?'
                  : 'Tell us about the partnership',
              alignLabelWithHint: true,
            ),
          ),
          const SizedBox(height: 28),
          ElevatedButton(
            onPressed: _submitting ? null : _submit,
            child: _submitting
                ? const SizedBox(
                    height: 20,
                    width: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('Send enquiry'),
          ),
        ],
      ),
    );
  }
}
