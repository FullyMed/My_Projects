import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/fare_result_card.dart';

FareResult _saved(String id, TransportMode mode) => FareResult(
      id: id,
      userId: 'u1',
      queryKey: 'q',
      mode: mode,
      distanceKm: 340,
      durationMinutes: 90,
      transferSummary: 'transfer_direct',
      fares: const FareBreakdown(adult: 100, student: 85, child: 50, senior: 50),
      source: FareSource.cache,
      createdAt: DateTime(2026, 12, 1, 9, 30),
      updatedAt: DateTime(2026, 12, 17, 18, 45),
    );

void main() {
  testWidgets('a saved estimate still says Mock data and shows its fetch time',
      (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: lightTheme,
      localizationsDelegates: const [
        TffLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: Scaffold(
        body: SingleChildScrollView(
          child: Column(children: [
            FareResultCard(result: _saved('mock_1', TransportMode.bus)),
            FareResultCard(
                result: _saved('api_tra_1000_4400', TransportMode.tra)),
          ]),
        ),
      ),
    ));
    await tester.pumpAndSettle();

    final l10n =
        TffLocalizations.of(tester.element(find.byType(FareResultCard).first));
    expect(find.text(l10n.sourceCached), findsNWidgets(2));
    expect(find.text(l10n.sourceMock), findsOneWidget);
    expect(find.textContaining('9:30'), findsNWidgets(2));
    expect(find.textContaining('18:45'), findsNothing);
  });
}
