#include "tree_sitter/parser.h"

#include <stdlib.h>

enum TokenType {
  ENUM_VALUE,
};

typedef struct {
  char *buf;
  size_t len;
  size_t cap;
} Scanner;

void *tree_sitter_tandem_external_scanner_create(void) {
  return calloc(1, sizeof(Scanner));
}

void tree_sitter_tandem_external_scanner_destroy(void *payload) {
  Scanner *scanner = payload;
  if (!scanner) return;
  free(scanner->buf);
  free(scanner);
}

unsigned tree_sitter_tandem_external_scanner_serialize(void *payload, char *buffer) {
  (void)payload;
  (void)buffer;
  return 0;
}

void tree_sitter_tandem_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
  (void)payload;
  (void)buffer;
  (void)length;
}

static bool is_space(int32_t c) {
  return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\v' || c == '\f';
}

static bool is_digit(int32_t c) {
  return c >= '0' && c <= '9';
}

static int hex_digit(int32_t c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}

static bool append(Scanner *scanner, char c) {
  if (scanner->len + 1 >= scanner->cap) {
    size_t cap = scanner->cap ? scanner->cap * 2 : 64;
    char *buf = realloc(scanner->buf, cap);
    if (!buf) return false;
    scanner->buf = buf;
    scanner->cap = cap;
  }
  scanner->buf[scanner->len++] = c;
  return true;
}

static bool scan_decimal_digits(Scanner *scanner, TSLexer *lexer, int digits) {
  for (;;) {
    if (is_digit(lexer->lookahead)) {
      if (!append(scanner, (char)lexer->lookahead)) return false;
      digits++;
      lexer->advance(lexer, false);
      continue;
    }
    if (lexer->lookahead == '_') {
      if (digits == 0) return false;
      lexer->advance(lexer, false);
      if (!is_digit(lexer->lookahead)) return false;
      continue;
    }
    return true;
  }
}

static bool scan_prefixed_integer(TSLexer *lexer, int base) {
  lexer->advance(lexer, false);
  uint64_t value = 0;
  int digits = 0;
  for (;;) {
    int d = hex_digit(lexer->lookahead);
    if (d >= 0 && d < base) {
      value = value * (uint64_t)base + (uint64_t)d;
      digits++;
      lexer->advance(lexer, false);
      continue;
    }
    if (lexer->lookahead != '_') break;
    if (digits == 0) return false;
    lexer->advance(lexer, false);
    int next = hex_digit(lexer->lookahead);
    if (next < 0 || next >= base) return false;
  }
  return digits > 0 && value <= 2147483647ULL;
}

bool tree_sitter_tandem_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
  if (!valid_symbols[ENUM_VALUE]) return false;
  Scanner *scanner = payload;
  if (!scanner) return false;

  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (!is_digit(lexer->lookahead)) return false;

  scanner->len = 0;
  if (lexer->lookahead == '0') {
    lexer->advance(lexer, false);
    int32_t next = lexer->lookahead;
    if (next == 'x' || next == 'X' || next == 'b' || next == 'B' || next == 'o' || next == 'O') {
      int base = (next == 'x' || next == 'X') ? 16 : (next == 'b' || next == 'B') ? 2 : 8;
      if (!scan_prefixed_integer(lexer, base)) return false;
      lexer->result_symbol = ENUM_VALUE;
      lexer->mark_end(lexer);
      return true;
    }
    if (!append(scanner, '0')) return false;
    if (!scan_decimal_digits(scanner, lexer, 1)) return false;
  } else {
    if (!scan_decimal_digits(scanner, lexer, 0)) return false;
  }

  if (lexer->lookahead == '.') {
    lexer->advance(lexer, false);
    if (!is_digit(lexer->lookahead)) return false;
    if (!append(scanner, '.')) return false;
    if (!scan_decimal_digits(scanner, lexer, 0)) return false;
  }

  if (lexer->lookahead == 'e' || lexer->lookahead == 'E') {
    lexer->advance(lexer, false);
    if (!append(scanner, 'e')) return false;
    if (lexer->lookahead == '+' || lexer->lookahead == '-') {
      if (!append(scanner, (char)lexer->lookahead)) return false;
      lexer->advance(lexer, false);
    }
    if (!is_digit(lexer->lookahead)) return false;
    if (!scan_decimal_digits(scanner, lexer, 0)) return false;
  }

  if (!append(scanner, '\0')) return false;
  double value = strtod(scanner->buf, NULL);
  if (!(value >= 0.0 && value <= 2147483647.0 && value == (double)(long long)value)) return false;

  lexer->result_symbol = ENUM_VALUE;
  lexer->mark_end(lexer);
  return true;
}
