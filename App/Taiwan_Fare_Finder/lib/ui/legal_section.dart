import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/theme.dart';

/// A single titled paragraph used on the Terms of Use / Privacy Policy pages.
class LegalSection extends StatelessWidget {
  const LegalSection({super.key, required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: text.titleMedium),
          const SizedBox(height: 6),
          Text(body, style: text.bodyMedium?.copyWith(height: 1.55)),
        ],
      ),
    );
  }
}
