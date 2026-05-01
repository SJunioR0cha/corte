# Security Specification - Corte e Pesagem

## 1. Data Invariants
- A `transaction` must have a valid `guttaPerchaType` and `movementType`.
- `weight` must always be a positive number.
- `createdAt` must be the server time.
- A `GuttaTip` must have a name, type, and standard weight.

## 2. The Dirty Dozen (Attack Payloads)
1. **Unauthorized Write**: Unauthenticated user trying to create a transaction.
2. **Identity Spoofing**: User A trying to set `userId` to User B in a transaction.
3. **Negative Weight**: Creating a transaction with weight -50kg.
4. **Invalid Type**: Creating a transaction with type "Nuclear Waste GP".
5. **Ghost Fields**: Adding `isVerified: true` to a transaction.
6. **Immutable Change**: Updating `createdAt` on an existing transaction.
7. **Invalid ID Poisoning**: Creating a document with a 2KB junk character ID.
8. **Large Payload**: Creating a tip with 1MB of observations text.
9. **Status Bypass**: Setting status to "Ultra Active" instead of "Ativa/Inativa".
10. **Orphaned Cutting**: Registering a "Corte" movement without a valid GP type.
11. **Future Timestamp**: Setting `createdAt` to year 2099.
12. **Blanket Read Scam**: Trying to list all transactions without being signed in.

## 3. Test Runner (Draft)
I will implement rules that reject these specifically.
