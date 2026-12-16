// Type-only check: it fails the typecheck if our types stop matching the shared API
// definitions in packages/shared. It does not run at all (no tests inside).
import type {
  Rule,
  MatchResult,
  Source,
  Severity,
  Category,
  Language,
  CompiledRule,
} from '../src/index.js';
import { matchText } from '../src/index.js';
import type {
  Rule as SharedRule,
} from '../../shared/src/rules.js';
import type {
  MatchResult as SharedMatchResult,
  MatchText as SharedMatchText,
} from '../../shared/src/interfaces.js';
import type {
  Source as SharedSource,
  Severity as SharedSeverity,
  Category as SharedCategory,
  Language as SharedLanguage,
} from '../../shared/src/common.js';

// "Same" means each type can be used where the other is expected.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Expect<T extends true> = T;

export type Checks = [
  Expect<Same<Rule, SharedRule>>,
  Expect<Same<MatchResult, SharedMatchResult>>,
  Expect<Same<Source, SharedSource>>,
  Expect<Same<Severity, SharedSeverity>>,
  Expect<Same<Category, SharedCategory>>,
  Expect<Same<Language, SharedLanguage>>,
];

// Our matchText must fit the shared "T06 - Shared matcher" signature.
export const matcher: SharedMatchText<CompiledRule> = matchText;
