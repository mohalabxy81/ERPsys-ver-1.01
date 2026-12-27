# ERPsys-Platform Agent Guidelines

## Testing policy
- All automated tests for `ERPsys-Platform` live in a single consolidated file: `tests/all.test.ts`.
- Always append new tests inside a labeled section block in `tests/all.test.ts`.
- Never create new `*.test.ts` or `*.spec.ts` files.
- Keep `ERPsys-Platform` strictly isolated from customer `ERPsys` code and containers.
