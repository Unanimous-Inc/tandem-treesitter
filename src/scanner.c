#include "tree_sitter/parser.h"

#include <stdint.h>
#include <stdlib.h>
#include <string.h>

enum TokenType {
  ENUM_VALUE,
  TYPE_ALIAS_NAME,
  ENUM_NAME,
  ENUM_MEMBER_NAME,
  LABEL_NAME,
  LABEL_END,
  JUMP_LABEL,
  BLOCK_OPEN,
  BORROW_AMP,
  YIELD_STOP,
  MINUS,
  REGEX,
  STATEMENT_FN,
  TEMPLATE_START,
  TEMPLATE_END,
};

// The state has to fit tree-sitter's 1024-byte serialization buffer. Names are
// kept as 32-bit FNV-1a hashes under three one-byte counts, which fits 253
// entries: the 248 below cover every shape in the Tandem corpus many times
// over (its largest file has 5 type aliases and its largest enum 14 members).
#define MAX_ALIAS_NAMES 120
#define MAX_ENUM_MEMBERS 96
#define MAX_LABELS 32

#define SERIALIZED_ENTRIES (MAX_ALIAS_NAMES + MAX_ENUM_MEMBERS + MAX_LABELS)
#define SERIALIZED_BYTES (4 + 4 * SERIALIZED_ENTRIES)
_Static_assert(SERIALIZED_BYTES <= 1024, "scanner state must fit the 1024-byte buffer");

typedef struct {
  char *buf;
  size_t len;
  size_t cap;
  uint32_t aliases[MAX_ALIAS_NAMES];
  size_t naliases;
  uint32_t members[MAX_ENUM_MEMBERS];
  size_t nmembers;
  uint32_t labels[MAX_LABELS];
  size_t nlabels;
  unsigned char tpl;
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
  Scanner *scanner = payload;
  if (!scanner) return 0;
  unsigned na = (unsigned)scanner->naliases;
  if (na > MAX_ALIAS_NAMES) na = MAX_ALIAS_NAMES;
  unsigned nm = (unsigned)scanner->nmembers;
  if (nm > MAX_ENUM_MEMBERS) nm = MAX_ENUM_MEMBERS;
  unsigned nl = (unsigned)scanner->nlabels;
  if (nl > MAX_LABELS) nl = MAX_LABELS;
  unsigned char counts[4] = {(unsigned char)na, (unsigned char)nm, (unsigned char)nl, scanner->tpl};
  memcpy(buffer, counts, sizeof counts);
  unsigned at = sizeof counts;
  memcpy(buffer + at, scanner->aliases, na * sizeof(uint32_t));
  at += na * sizeof(uint32_t);
  memcpy(buffer + at, scanner->members, nm * sizeof(uint32_t));
  at += nm * sizeof(uint32_t);
  memcpy(buffer + at, scanner->labels, nl * sizeof(uint32_t));
  at += nl * sizeof(uint32_t);
  return at;
}

void tree_sitter_tandem_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
  Scanner *scanner = payload;
  if (!scanner) return;
  scanner->naliases = 0;
  scanner->nmembers = 0;
  scanner->nlabels = 0;
  scanner->tpl = 0;
  if (length < 4) return;
  unsigned na = (unsigned char)buffer[0];
  unsigned nm = (unsigned char)buffer[1];
  unsigned nl = (unsigned char)buffer[2];
  scanner->tpl = (unsigned char)buffer[3];
  if (na > MAX_ALIAS_NAMES) na = MAX_ALIAS_NAMES;
  if (nm > MAX_ENUM_MEMBERS) nm = MAX_ENUM_MEMBERS;
  if (nl > MAX_LABELS) nl = MAX_LABELS;
  unsigned at = 4;
  unsigned left = (length - at) / sizeof(uint32_t);
  if (na > left) na = left;
  memcpy(scanner->aliases, buffer + at, na * sizeof(uint32_t));
  at += na * sizeof(uint32_t);
  left -= na;
  scanner->naliases = na;
  if (nm > left) nm = left;
  memcpy(scanner->members, buffer + at, nm * sizeof(uint32_t));
  at += nm * sizeof(uint32_t);
  left -= nm;
  scanner->nmembers = nm;
  if (nl > left) nl = left;
  memcpy(scanner->labels, buffer + at, nl * sizeof(uint32_t));
  scanner->nlabels = nl;
}

static bool is_space(int32_t c) {
  return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\v' || c == '\f';
}

static bool is_digit(int32_t c) {
  return c >= '0' && c <= '9';
}

static bool is_ident_start(int32_t c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_';
}

static bool is_ident_part(int32_t c) {
  return is_ident_start(c) || is_digit(c);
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

// A type alias name is read so a repeated `type A = ...` can be rejected the
// way parser.c's parse_type_alias rejects it. Names are kept as 32-bit hashes
// in the serialized scanner state.
static bool is_reserved_word(const char *word, size_t len);

static bool scan_type_alias_name(Scanner *scanner, TSLexer *lexer) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (!is_ident_start(lexer->lookahead)) return false;
  char word[16];
  size_t n = 0;
  uint32_t hash = 2166136261u;
  while (is_ident_part(lexer->lookahead)) {
    if (n < sizeof word) word[n] = (char)lexer->lookahead;
    n++;
    hash ^= (uint32_t)(unsigned char)lexer->lookahead;
    hash *= 16777619u;
    lexer->advance(lexer, false);
  }
  if (n <= sizeof word && is_reserved_word(word, n)) return false;
  for (size_t i = 0; i < scanner->naliases; i++)
    if (scanner->aliases[i] == hash) return false;
  if (scanner->naliases < MAX_ALIAS_NAMES)
    scanner->aliases[scanner->naliases++] = hash;
  lexer->result_symbol = TYPE_ALIAS_NAME;
  lexer->mark_end(lexer);
  return true;
}

// The enum name is read only to reset the member list: a member name may not
// repeat within one enum, the way parse_enum_decl rejects it.
static bool scan_enum_name(Scanner *scanner, TSLexer *lexer) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (!is_ident_start(lexer->lookahead)) return false;
  char word[16];
  size_t n = 0;
  do {
    if (n < sizeof word) word[n] = (char)lexer->lookahead;
    n++;
    lexer->advance(lexer, false);
  } while (is_ident_part(lexer->lookahead));
  if (n <= sizeof word && is_reserved_word(word, n)) return false;
  scanner->nmembers = 0;
  lexer->result_symbol = ENUM_NAME;
  lexer->mark_end(lexer);
  return true;
}

static bool scan_enum_member_name(Scanner *scanner, TSLexer *lexer) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (!is_ident_start(lexer->lookahead)) return false;
  char word[16];
  size_t n = 0;
  uint32_t hash = 2166136261u;
  while (is_ident_part(lexer->lookahead)) {
    if (n < sizeof word) word[n] = (char)lexer->lookahead;
    n++;
    hash ^= (uint32_t)(unsigned char)lexer->lookahead;
    hash *= 16777619u;
    lexer->advance(lexer, false);
  }
  if (n <= sizeof word && is_reserved_word(word, n)) return false;
  for (size_t i = 0; i < scanner->nmembers; i++)
    if (scanner->members[i] == hash) return false;
  if (scanner->nmembers < MAX_ENUM_MEMBERS)
    scanner->members[scanner->nmembers++] = hash;
  lexer->result_symbol = ENUM_MEMBER_NAME;
  lexer->mark_end(lexer);
  return true;
}

// A loop label is pushed when it is declared and popped when the labelled
// loop ends; `break` and `continue` labels must name one that is still open.
static uint32_t hash_identifier(TSLexer *lexer) {
  uint32_t hash = 2166136261u;
  while (is_ident_part(lexer->lookahead)) {
    hash ^= (uint32_t)(unsigned char)lexer->lookahead;
    hash *= 16777619u;
    lexer->advance(lexer, false);
  }
  return hash;
}

// Called after the label name is marked, so the whitespace and word that
// follow are read without skipping: a skip advance would move the token's
// start past the mark and collapse the label to an empty span.
static bool loop_word_follows(TSLexer *lexer) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, false);
  char word[6];
  int n = 0;
  while (is_ident_part(lexer->lookahead) && n < 5) {
    word[n++] = (char)lexer->lookahead;
    lexer->advance(lexer, false);
  }
  word[n] = 0;
  return strcmp(word, "while") == 0 || strcmp(word, "for") == 0 ||
         strcmp(word, "do") == 0;
}

// compiler/lexer.c's KEYWORDS table: a keyword is a token, not a name, so
// parser.c's label check (`cur(p, 0)->type == TOK_NAME`) rejects a keyword
// where a label is declared.
static bool is_reserved_word(const char *word, size_t len) {
  static const char *const RESERVED[] = {
      "let", "const", "fn", "return", "if", "else", "while", "do", "for",
      "of", "in", "switch", "case", "break", "continue", "true", "false",
      "null", "undefined", "async", "await", "yield", "class", "new",
      "super", "import", "export", "throw", "try", "catch", "finally", NULL};
  for (size_t i = 0; RESERVED[i]; i++)
    if (strlen(RESERVED[i]) == len && memcmp(RESERVED[i], word, len) == 0)
      return true;
  return false;
}

static bool scan_label_name(Scanner *scanner, TSLexer *lexer, const bool *valid_symbols) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (!is_ident_start(lexer->lookahead)) return false;
  char word[16];
  size_t n = 0;
  uint32_t hash = 2166136261u;
  while (is_ident_part(lexer->lookahead)) {
    if (n < sizeof word) word[n] = (char)lexer->lookahead;
    n++;
    hash ^= (uint32_t)(unsigned char)lexer->lookahead;
    hash *= 16777619u;
    lexer->advance(lexer, false);
  }
  // `fn` followed by a name is a declaration in parser.c, not a function
  // expression that can be called: `fn f(): void {}()` is an error there,
  // while `fn(): void {}()` and `let g = fn f(): void {}();` parse. The word
  // is reserved for a label, so this is the one place it is read.
  if (n == 2 && word[0] == 'f' && word[1] == 'n') {
    if (!valid_symbols[STATEMENT_FN]) return false;
    lexer->mark_end(lexer);
    int32_t c = lexer->lookahead;
    while (is_space(c)) {
      lexer->advance(lexer, false);
      c = lexer->lookahead;
    }
    if (c == '*') {
      lexer->advance(lexer, false);
      c = lexer->lookahead;
      while (is_space(c)) {
        lexer->advance(lexer, false);
        c = lexer->lookahead;
      }
    }
    if (!is_ident_start(c)) return false;
    lexer->result_symbol = STATEMENT_FN;
    return true;
  }
  if (n <= sizeof word && is_reserved_word(word, n)) return false;
  if (!valid_symbols[LABEL_NAME]) return false;
  lexer->mark_end(lexer);
  // After mark_end the lookahead is not part of the token, so it is read
  // without skipping: skip=true would drop the label text from the tree.
  while (is_space(lexer->lookahead)) lexer->advance(lexer, false);
  if (lexer->lookahead != ':') return false;
  lexer->advance(lexer, false);
  if (!loop_word_follows(lexer)) return false;
  if (scanner->nlabels < MAX_LABELS)
    scanner->labels[scanner->nlabels++] = hash;
  lexer->result_symbol = LABEL_NAME;
  return true;
}

static bool scan_jump_label(Scanner *scanner, TSLexer *lexer) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (!is_ident_start(lexer->lookahead)) return false;
  uint32_t hash = hash_identifier(lexer);
  lexer->mark_end(lexer);
  for (size_t i = 0; i < scanner->nlabels; i++)
    if (scanner->labels[i] == hash) {
      lexer->result_symbol = JUMP_LABEL;
      return true;
    }
  return false;
}

static bool scan_label_end(Scanner *scanner, TSLexer *lexer) {
  while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
  if (scanner->nlabels > 0) scanner->nlabels--;
  lexer->mark_end(lexer);
  lexer->result_symbol = LABEL_END;
  return true;
}

// parser.c's is_yield_stop: a yield with no operand may only be followed by
// `;`, `)`, `}`, `]`, `,`, `:` or the end of input. The token is zero width;
// the whitespace and comments before the stop belong to the gap.
// parser.c's parse_unary reads the `&`, then takes a name `mut` -- whitespace
// and comments between them are skipped like any token boundary -- as the
// modifier and requires an operand after it. So `&mut;` and `&mut.x` are
// errors there, while this grammar would read `mut` as the operand itself. The
// ampersand token is therefore withheld when `mut` is followed by nothing that
// can start an expression; the `&` stays marked as the token end, so a `mut`
// with an operand is still the plain ampersand the grammar expects.
enum { BORROW_MUT_NONE = 0, BORROW_MUT_OPERAND, BORROW_MUT_NO_OPERAND };

static void skip_space_and_comments(TSLexer *lexer) {
  for (;;) {
    if (is_space(lexer->lookahead)) {
      lexer->advance(lexer, false);
      continue;
    }
    if (lexer->lookahead != '/') return;
    lexer->advance(lexer, false);
    if (lexer->lookahead == '/') {
      while (lexer->lookahead != '\n' && lexer->lookahead != 0) lexer->advance(lexer, false);
      continue;
    }
    if (lexer->lookahead == '*') {
      lexer->advance(lexer, false);
      while (lexer->lookahead != 0) {
        if (lexer->lookahead == '*') {
          lexer->advance(lexer, false);
          if (lexer->lookahead == '/') {
            lexer->advance(lexer, false);
            break;
          }
          continue;
        }
        lexer->advance(lexer, false);
      }
      continue;
    }
    return;
  }
}

static bool starts_expression(int32_t c) {
  if (is_ident_start(c) || is_digit(c)) return true;
  switch (c) {
    case '"':
    case '\'':
    case '`':
    case '(':
    case '[':
    case '{':
    case '&':
    case '!':
    case '-':
    case '~':
    case '/':
      return true;
    default:
      return false;
  }
}

static int scan_borrow_mut(TSLexer *lexer) {
  skip_space_and_comments(lexer);
  if (lexer->lookahead != 'm') return BORROW_MUT_NONE;
  lexer->advance(lexer, false);
  if (lexer->lookahead != 'u') return BORROW_MUT_NONE;
  lexer->advance(lexer, false);
  if (lexer->lookahead != 't') return BORROW_MUT_NONE;
  lexer->advance(lexer, false);
  if (is_ident_part(lexer->lookahead)) return BORROW_MUT_NONE;
  skip_space_and_comments(lexer);
  return starts_expression(lexer->lookahead) ? BORROW_MUT_OPERAND : BORROW_MUT_NO_OPERAND;
}

// A regular expression literal is the scanner's token because compiler/lexer.c
// has no `TOK_REGEX` case in regex_allowed(): a `/` after one is read as the
// start of another regular expression, which runs to the end of the line and
// is the "Unterminated regular expression literal" error. So a literal that is
// followed by a `/` (other than the start of a comment) does not stand: the
// scan fails and the delimiter is left to start the second pattern's error.
static bool scan_regex(TSLexer *lexer) {
  lexer->advance(lexer, false);  // opening '/'
  // A comment is read before a regular expression in compiler/lexer.c, and
  // `/=` is the operator, not a pattern (`peek(1) != '='`).
  if (lexer->lookahead == '/' || lexer->lookahead == '*' || lexer->lookahead == '=') return false;
  bool in_class = false;
  int units = 0;
  for (;;) {
    int32_t c = lexer->lookahead;
    if (c == 0 || c == '\n' || c == '\r') return false;
    if (c == '\\') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == 0) return false;
      lexer->advance(lexer, false);
      units++;
      continue;
    }
    if (c == '[') in_class = true;
    else if (c == ']') in_class = false;
    else if (c == '/' && !in_class) {
      lexer->advance(lexer, false);
      break;
    }
    lexer->advance(lexer, false);
    units++;
  }
  if (units == 0) return false;
  while (is_ident_start(lexer->lookahead)) lexer->advance(lexer, false);
  lexer->mark_end(lexer);
  int32_t c = lexer->lookahead;
  while (is_space(c)) {
    lexer->advance(lexer, false);
    c = lexer->lookahead;
  }
  if (c == '/') {
    lexer->advance(lexer, false);
    if (lexer->lookahead != '/' && lexer->lookahead != '*') return false;
  }
  return true;
}

static bool scan_yield_stop(Scanner *scanner, TSLexer *lexer) {
  for (;;) {
    while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
    if (lexer->lookahead != '/') break;
    lexer->advance(lexer, true);
    if (lexer->lookahead == '/') {
      while (lexer->lookahead != '\n' && lexer->lookahead != 0)
        lexer->advance(lexer, true);
      continue;
    }
    if (lexer->lookahead == '*') {
      lexer->advance(lexer, true);
      int32_t prev = 0;
      while (lexer->lookahead != 0) {
        int32_t c = lexer->lookahead;
        lexer->advance(lexer, true);
        if (prev == '*' && c == '/') break;
        prev = c;
      }
      continue;
    }
    return false;
  }
  int32_t c = lexer->lookahead;
  // Inside a template substitution the closing brace is TOK_TPL_EXPR_END in
  // compiler/lexer.c, not the TOK_PUNC `}` of is_yield_stop, so `${yield}` is
  // an error there while `yield }` in a block stays a bare yield.
  if (c == '}' && scanner->tpl > 0) return false;
  if (c == 0 || c == ';' || c == ')' || c == '}' || c == ']' || c == ',' || c == ':') {
    lexer->mark_end(lexer);
    lexer->result_symbol = YIELD_STOP;
    return true;
  }
  return false;
}

bool tree_sitter_tandem_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
  Scanner *scanner = payload;
  if (!scanner) return false;
  if (valid_symbols[YIELD_STOP] && scan_yield_stop(scanner, lexer)) return true;
  if (valid_symbols[BLOCK_OPEN]) {
    while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
    if (lexer->lookahead == '{') {
      lexer->advance(lexer, false);
      lexer->mark_end(lexer);
      lexer->result_symbol = BLOCK_OPEN;
      return true;
    }
  }
  if (valid_symbols[TEMPLATE_START] && lexer->lookahead == '$') {
    lexer->advance(lexer, false);
    if (lexer->lookahead == '{') {
      lexer->advance(lexer, false);
      lexer->mark_end(lexer);
      scanner->tpl++;
      lexer->result_symbol = TEMPLATE_START;
      return true;
    }
    return false;
  }
  if (valid_symbols[TEMPLATE_END]) {
    while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
    if (lexer->lookahead == '}') {
      lexer->advance(lexer, false);
      lexer->mark_end(lexer);
      if (scanner->tpl > 0) scanner->tpl--;
      lexer->result_symbol = TEMPLATE_END;
      return true;
    }
  }
  if (valid_symbols[REGEX]) {
    while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
    if (lexer->lookahead == '/' && scan_regex(lexer)) {
      lexer->result_symbol = REGEX;
      return true;
    }
  }
  if (valid_symbols[MINUS]) {
    while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
    if (lexer->lookahead == '-') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '-' || lexer->lookahead == '=') return false;
      lexer->mark_end(lexer);
      lexer->result_symbol = MINUS;
      return true;
    }
  }
  if (valid_symbols[BORROW_AMP]) {
    while (is_space(lexer->lookahead)) lexer->advance(lexer, true);
    if (lexer->lookahead == '&') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '&') return false;
      lexer->mark_end(lexer);
      if (scan_borrow_mut(lexer) == BORROW_MUT_NO_OPERAND) return false;
      lexer->result_symbol = BORROW_AMP;
      return true;
    }
  }
  if (valid_symbols[LABEL_NAME] || valid_symbols[STATEMENT_FN]) return scan_label_name(scanner, lexer, valid_symbols);
  if (valid_symbols[LABEL_END]) return scan_label_end(scanner, lexer);
  if (valid_symbols[JUMP_LABEL]) return scan_jump_label(scanner, lexer);
  if (valid_symbols[TYPE_ALIAS_NAME]) return scan_type_alias_name(scanner, lexer);
  if (valid_symbols[ENUM_NAME]) return scan_enum_name(scanner, lexer);
  if (valid_symbols[ENUM_MEMBER_NAME]) return scan_enum_member_name(scanner, lexer);
  if (!valid_symbols[ENUM_VALUE]) return false;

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
