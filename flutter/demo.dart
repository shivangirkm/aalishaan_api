// Run from the project root with: dart flutter/demo.dart
import 'aalishaan_api.dart';

import 'dart:io';

Future<void> main() async {
  final api = AalishaanApi(baseUrl: 'http://127.0.0.1:4100/api/v1/');
  try {
    final city = (await api.cities('Zirakpur'))['data'].first;
    final projects = await api.projects({
      'city_id': '${city["id"]}',
      'category': 'apartment',
    });
    final project = (await api.project(projects['data'].first['id']))['data'];
    final unit = project['units'].first;
    print('${project["name"]} • ${unit["label"]}');
    await api.guest();
    await api.save(project['id'], true);
    try {
      await api.details(unit['id']);
      throw StateError('Protected route should return 403.');
    } on ApiFailure catch (e) {
      if (e.code != 403) rethrow;
      print('Before OTP: ${e.code} ${e.key}');
    }
    final otp = (await api.requestOtp(
      name: 'Local test',
      city: 'Mohali',
      mobile: '9000000012',
      consent: true,
      unitId: unit['id'],
    ))['data'];
    await api.verify(otp['challenge_id'], otp['demo_code']);
    final unlocked = (await api.details(unit['id']))['data'];
    print(
      'After OTP: INR ${unlocked["price"]} • available ${unlocked["available"]}',
    );
    await api.logout();
  } on ApiFailure catch (e) {
    print('${e.code} ${e.key} ${e.message}');
    exitCode = 1;
  }
}
