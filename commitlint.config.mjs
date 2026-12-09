export default {
  extends: ['@commitlint/config-conventional'],
  // Product names (Iterra, WebGPU, NOWPayments) are proper nouns in subjects.
  rules: { 'subject-case': [0], 'body-max-line-length': [0] },
};
