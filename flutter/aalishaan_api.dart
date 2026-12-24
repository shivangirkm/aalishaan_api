// Plain Dart networking for Android and iOS. No Flutter plugins required.
import 'dart:io';
import 'dart:convert';
import 'dart:async';

typedef Json = Map<String, dynamic>;

class ApiFailure implements Exception {
  final int code;
  final String key, message;
  final String? requestId;
  final Json fields;
  const ApiFailure(
    this.code,
    this.key,
    this.message, {
    this.requestId,
    this.fields = const {},
  });
  @override
  String toString() => message;
}

class AalishaanApi {
  AalishaanApi({String? baseUrl}) : base = Uri.parse(baseUrl ?? _defaultUrl());
  final Uri base;
  String? token;
  static String _defaultUrl() {
    const url = String.fromEnvironment('API_BASE_URL');
    if (url.isNotEmpty) return url;
    return Platform.isAndroid
        ? 'http://10.0.2.2:4100/api/v1/'
        : 'http://127.0.0.1:4100/api/v1/';
  }

  Uri media(String path) => base.resolve(path);
  Future<Json> send(
    String path, {
    String method = 'GET',
    Json? body,
    Map<String, String>? query,
  }) async {
    final prefix = base.path.replaceFirst(RegExp(r'/+$'), '');
    final uri = base.replace(
      path: '$prefix/${path.replaceFirst(RegExp(r"^/+"), "")}',
      queryParameters: query,
    );
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
    try {
      final req = await client.openUrl(method, uri);
      req.followRedirects = false;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      if (token != null)
        req.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
      if (body != null) {
        req.headers.contentType = ContentType.json;
        req.add(utf8.encode(jsonEncode(body)));
      }
      final res = await req.close().timeout(const Duration(seconds: 20));
      final raw = await utf8.decoder
          .bind(res)
          .join()
          .timeout(const Duration(seconds: 15));
      final response = jsonDecode(raw);
      if (response is! Json || response['code'] != res.statusCode)
        throw const FormatException();
      if (response['status'] != 1 || res.statusCode >= 400) {
        final error = response['error'] is Json
            ? response['error'] as Json
            : <String, dynamic>{};
        if (res.statusCode == 401 && error['key'] == 'SESSION_REQUIRED')
          token = null;
        throw ApiFailure(
          res.statusCode,
          error['key'] ?? 'HTTP_ERROR',
          response['message'] ?? 'Request failed.',
          fields: error['fields'] ?? {},
          requestId: response['request_id'],
        );
      }
      return response;
    } on TimeoutException {
      throw const ApiFailure(
        0,
        'TIMEOUT',
        'Request timed out. Check the result before retrying.',
      );
    } on IOException {
      throw const ApiFailure(
        0,
        'NETWORK',
        'Check your connection and the server address.',
      );
    } on FormatException {
      throw const ApiFailure(
        0,
        'INVALID_RESPONSE',
        'Unexpected response. Check the API URL.',
      );
    } finally {
      client.close(force: true);
    }
  }

  Future<Json> _session(String path, Json body) async {
    final data = (await send(path, method: 'POST', body: body))['data'] as Json;
    token = data['token'] as String;
    return data;
  }

  Future<Json> guest() => _session('sessions/guest', {});
  Future<Json> admin(String email, String password) =>
      _session('admin/login', {'email': email, 'password': password});
  Future<Json> cities([String search = '']) =>
      send('cities', query: {'q': search});
  Future<Json> areas(int city) => send('cities/$city/areas');
  Future<Json> projects(Map<String, String> filters) =>
      send('projects', query: filters);
  Future<Json> project(int id) => send('projects/$id');
  Future<Json> save(int id, bool saved) =>
      send('saved/$id', method: saved ? 'PUT' : 'DELETE');
  Future<Json> requestOtp({
    required String name,
    required String city,
    required String mobile,
    required bool consent,
    int? unitId,
  }) => send(
    'otp/request',
    method: 'POST',
    body: {
      'name': name,
      'city': city,
      'mobile': mobile,
      'consent': consent,
      if (unitId != null) 'unit_id': unitId,
    },
  );
  Future<Json> verify(String challenge, String code) =>
      _session('otp/verify', {'challenge_id': challenge, 'code': code});
  Future<Json> details(int id) => send('units/$id/details');
  Future<Json> callback(int id, String message) => send(
    'enquiries',
    method: 'POST',
    body: {'unit_id': id, 'message': message},
  );
  Future<void> logout() async {
    try {
      await send('logout', method: 'POST');
    } finally {
      token = null;
    }
  }
}
