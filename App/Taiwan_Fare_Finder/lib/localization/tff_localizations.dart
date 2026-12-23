import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';

class TffLocalizations {
  const TffLocalizations(this.locale, this._strings);

  final Locale locale;
  final Map<String, String> _strings;

  static TffLocalizations of(BuildContext context) => Localizations.of<TffLocalizations>(context, TffLocalizations)!;

  static const LocalizationsDelegate<TffLocalizations> delegate = _TffLocalizationsDelegate();

  String _t(String key) {
    final v = _strings[key] ?? key;
    assert(() {
      final looksLikeKey = v == key || v.startsWith('compare') || v.startsWith('search') || v.startsWith('locationPicker') || v.startsWith('settings');
      if (looksLikeKey) {
        debugPrint('TffLocalizations: possible key leak: key="$key" value="$v" locale=${locale.toLanguageTag()}');
      }
      return true;
    }());
    return v;
  }

  String get appTitle => _t('appTitle');
  String get tabSearch => _t('tabSearch');
  String get tabCompare => _t('tabCompare');
  String get tabSaved => _t('tabSaved');
  String get settings => _t('settings');
  String get origin => _t('origin');
  String get destination => _t('destination');
  String get swap => _t('swap');
  String get transportMode => _t('transportMode');
  String get transportModes => _t('transportModes');
  String get searchFares => _t('searchFares');
  String get compareFares => _t('compareFares');
  String get results => _t('results');
  String get noResults => _t('noResults');
  String get searchEmptyPickTitle => _t('searchEmptyPickTitle');
  String get searchEmptyPickBody => _t('searchEmptyPickBody');
  String get searchEmptyReadyTitle => _t('searchEmptyReadyTitle');
  String get searchEmptyReadyBody => _t('searchEmptyReadyBody');
  String get searchEmptyNoResultsTitle => _t('searchEmptyNoResultsTitle');
  String get searchEmptyNoResultsBody => _t('searchEmptyNoResultsBody');
  String get offlineNoCache => _t('offlineNoCache');
  String get showingCachedResults => _t('showingCachedResults');
  String get adult => _t('adult');
  String get student => _t('student');
  String get child => _t('child');
  String get senior => _t('senior');
  String get minutesShort => _t('minutesShort');
  String get kmShort => _t('kmShort');
  String get favorite => _t('favorite');
  String get unfavorite => _t('unfavorite');
  String get favorites => _t('favorites');
  String favoritesFull(int count) => _t('favoritesFull').replaceAll('{count}', '$count');
  String get history => _t('history');
  String get emptyFavorites => _t('emptyFavorites');
  String get emptyFavoritesBody => _t('emptyFavoritesBody');
  String get emptyHistory => _t('emptyHistory');
  String get emptyHistoryBody => _t('emptyHistoryBody');
  String get rerun => _t('rerun');
  String get delete => _t('delete');
  String get clear => _t('clear');
  String get clearAll => _t('clearAll');
  String get language => _t('language');
  String get theme => _t('theme');
  String get themeSystem => _t('themeSystem');
  String get themeLight => _t('themeLight');
  String get themeDark => _t('themeDark');

  // Data mode / future API
  String get dataMode => _t('dataMode');
  String get dataModeBody => _t('dataModeBody');
  String get dataModeMock => _t('dataModeMock');
  String get dataModeApi => _t('dataModeApi');
  String get offlineMode => _t('offlineMode');
  String get offlineModeBody => _t('offlineModeBody');
  String get manageOfflineData => _t('manageOfflineData');
  String get manageOfflineDataBody => _t('manageOfflineDataBody');
  String get cachedQueries => _t('cachedQueries');
  String get cachedResults => _t('cachedResults');
  String get clearOfflineData => _t('clearOfflineData');
  String get dataManagement => _t('dataManagement');
  String get clearCache => _t('clearCache');
  String get clearHistory => _t('clearHistory');
  String get clearFavorites => _t('clearFavorites');
  String get cancel => _t('cancel');
  String get confirm => _t('confirm');
  String get confirmDialogBody => _t('confirmDialogBody');
  String get cleared => _t('cleared');

  // Settings: language names (shown inside the language selector)
  String get settingsLanguageEnglish => _t('settingsLanguageEnglish');
  String get settingsLanguageChineseHant => _t('settingsLanguageChineseHant');
  String get settingsLanguageIndonesian => _t('settingsLanguageIndonesian');
  String get modesHSR => _t('modesHSR');
  String get modesTRA => _t('modesTRA');
  String get modesMRT => _t('modesMRT');
  String get modesBus => _t('modesBus');
  String get modesYouBike => _t('modesYouBike');

  /// Localized label for [mode] (single source for every page/card).
  String modeLabel(TransportMode mode) => switch (mode) {
        TransportMode.hsr => modesHSR,
        TransportMode.tra => modesTRA,
        TransportMode.mrt => modesMRT,
        TransportMode.bus => modesBus,
        TransportMode.youBike => modesYouBike,
      };

  /// e.g. "HSR • TRA • MRT"
  String modesLabel(Iterable<TransportMode> modes) => modes.map(modeLabel).join(' • ');
  String get compareHint => _t('compareHint');
  String get pickRouteFirst => _t('pickRouteFirst');

  // Passive validation helper text
  String get searchDisabledHelper => _t('searchDisabledHelper');
  String get compareDisabledHelper => _t('compareDisabledHelper');

  // Location picker
  String get locationPickerSearchTitle => _t('locationPickerSearchTitle');
  String get locationPickerCtaChoose => _t('locationPickerCtaChoose');
  String get locationPickerRecentTitle => _t('locationPickerRecentTitle');
  String get locationPickerPopularTitle => _t('locationPickerPopularTitle');
  String get locationPickerBrowseByCity => _t('locationPickerBrowseByCity');
  String get locationPickerNoResultsTitle => _t('locationPickerNoResultsTitle');
  String get locationPickerNoResultsBody => _t('locationPickerNoResultsBody');

  // Results UI
  String get lastUpdated => _t('lastUpdated');
  String get sourceMock => _t('sourceMock');
  String get estimateLineLegend => _t('estimateLineLegend');
  String get sourceCached => _t('sourceCached');
  String get sourceLive => _t('sourceLive');
  String get sourceOfficial => _t('sourceOfficial');
  String get noteDiscountsVary => _t('noteDiscountsVary');
  String noteTraLocalPrice(String price) => _t('noteTraLocalPrice').replaceAll('{price}', price);
  String get noteTraLocalOnly => _t('noteTraLocalOnly');
  String get noteTraLocalChange => _t('noteTraLocalChange');
  String get noteMetroTaipeiChild => _t('noteMetroTaipeiChild');
  String get noteMetroNotListed => _t('noteMetroNotListed');
  String get estimatedShort => _t('estimatedShort');

  // Route not served by a mode (API mode, e.g. HSR from Keelung)
  String get routeNotServedTitle => _t('routeNotServedTitle');
  String routeNotServedBody(String mode) => _t('routeNotServedBody').replaceAll('{mode}', mode);
  String routeNotServedList(String modes) => _t('routeNotServedList').replaceAll('{modes}', modes);
  String get routeSplitFareTitle => _t('routeSplitFareTitle');
  String get routeSplitFareBody => _t('routeSplitFareBody');
  String get routeSplitFareList => _t('routeSplitFareList');

  // A mode with no fare to show in a comparison (API mode)
  String modesFailed(String modes) => _t('modesFailed').replaceAll('{modes}', modes);
  String modesNotSaved(String modes) => _t('modesNotSaved').replaceAll('{modes}', modes);

  // Transfers
  String get transferDirect => _t('transferDirect');
  String get transferOne => _t('transferOne');
  String get transferOneToTwo => _t('transferOneToTwo');
  String get transferTwo => _t('transferTwo');
  String get transferNeeded => _t('transferNeeded');
  String get transferDockSwap => _t('transferDockSwap');

  // Errors / retry
  String get errorTitle => _t('errorTitle');
  String get errorSearchFailed => _t('errorSearchFailed');
  String get retry => _t('retry');

  // Data mode errors

  // Compare: selection + sorting
  String compareSelectedCountLabel(int count) => _t('compareSelectedCountLabel').replaceAll('{count}', '$count');
  String get selectAll => _t('selectAll');
  String get compareSortLabel => _t('compareSortLabel');
  String get compareSortCheapest => _t('compareSortCheapest');
  String get compareSortFastest => _t('compareSortFastest');
  String get compareSortFewestTransfers => _t('compareSortFewestTransfers');

  // Publish checklist: privacy + about
  String get privacy => _t('privacy');
  String get privacyBody => _t('privacyBody');
  String get privacyReadMore => _t('privacyReadMore');
  String get about => _t('about');
  String get aboutVersion => _t('aboutVersion');
  String get aboutDataSource => _t('aboutDataSource');
  String get aboutTdxCredit => _t('aboutTdxCredit');
  String aboutMetroDate(String date) => _t('aboutMetroDate').replaceAll('{date}', date);

  // 404 / unknown route
  String get notFoundTitle => _t('notFoundTitle');
  String get notFoundBody => _t('notFoundBody');
  String get notFoundBackToSearch => _t('notFoundBackToSearch');

  // Terms of Use
  String get termsOfUse => _t('termsOfUse');
  String get termsLastUpdated => _t('termsLastUpdated');
  String get termsIntro => _t('termsIntro');
  String get termsSection1Title => _t('termsSection1Title');
  String get termsSection1Body => _t('termsSection1Body');
  String get termsSection2Title => _t('termsSection2Title');
  String get termsSection2Body => _t('termsSection2Body');
  String get termsSection3Title => _t('termsSection3Title');
  String get termsSection3Body => _t('termsSection3Body');
  String get termsSection4Title => _t('termsSection4Title');
  String get termsSection4Body => _t('termsSection4Body');
  String get termsSection5Title => _t('termsSection5Title');
  String get termsSection5Body => _t('termsSection5Body');
  String get termsSection6Title => _t('termsSection6Title');
  String get termsSection6Body => _t('termsSection6Body');
  String get termsSection7Title => _t('termsSection7Title');
  String get termsSection7Body => _t('termsSection7Body');
  String get termsSection8Title => _t('termsSection8Title');
  String get termsSection8Body => _t('termsSection8Body');

  // Privacy Policy (full page — distinct from the short Settings blurb above)
  String get privacyPolicyTitle => _t('privacyPolicyTitle');
  String get privacyLastUpdated => _t('privacyLastUpdated');
  String get privacyPolicyIntro => _t('privacyPolicyIntro');
  String get privacySection1Title => _t('privacySection1Title');
  String get privacySection1Body => _t('privacySection1Body');
  String get privacySection2Title => _t('privacySection2Title');
  String get privacySection2Body => _t('privacySection2Body');
  String get privacySection3Title => _t('privacySection3Title');
  String get privacySection3Body => _t('privacySection3Body');
  String get privacySection4Title => _t('privacySection4Title');
  String get privacySection4Body => _t('privacySection4Body');
  String get privacySection5Title => _t('privacySection5Title');
  String get privacySection5Body => _t('privacySection5Body');
  String get privacySection6Title => _t('privacySection6Title');
  String get privacySection6Body => _t('privacySection6Body');
  String get privacySection7Title => _t('privacySection7Title');
  String get privacySection7Body => _t('privacySection7Body');
}

class _TffLocalizationsDelegate extends LocalizationsDelegate<TffLocalizations> {
  const _TffLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) => locale.languageCode == 'en' || locale.languageCode == 'id' || locale.languageCode == 'zh';

  @override
  Future<TffLocalizations> load(Locale locale) async {
    final tag = _tag(locale);
    final asset = 'lib/l10n/app_$tag.arb';
    final fallback = 'lib/l10n/app_en.arb';

    Map<String, dynamic> decoded;
    try {
      final raw = await rootBundle.loadString(asset);
      decoded = jsonDecode(raw) as Map<String, dynamic>;
    } catch (e) {
      debugPrint('TffLocalizations: failed to load $asset ($e). Falling back.');
      final raw = await rootBundle.loadString(fallback);
      decoded = jsonDecode(raw) as Map<String, dynamic>;
    }

    final strings = <String, String>{};
    for (final entry in decoded.entries) {
      if (entry.key.startsWith('@@')) continue;
      final v = entry.value;
      if (v is String) strings[entry.key] = v;
    }

    return TffLocalizations(locale, strings);
  }

  String _tag(Locale locale) {
    if (locale.languageCode == 'zh') {
      if (locale.scriptCode == 'Hant') return 'zh_Hant';
      return 'zh';
    }
    if (locale.languageCode == 'id') return 'id';
    return 'en';
  }

  @override
  bool shouldReload(covariant LocalizationsDelegate<TffLocalizations> old) => false;
}
