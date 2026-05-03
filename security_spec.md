# Security Spec - Admin Portal

## Data Invariants
1. A **Product** must have a non-negative stock.
2. An **Order** must have at least one item.
3. **Total Amount** in an order must be the sum of `priceAtOrder * quantity` for all items.
4. **Order Status** can only transition from `pending` to `completed` or `cancelled`. Once `completed` or `cancelled`, it is terminal (except for admins).
5. **Stock** must be decremented on order creation and incremented on order cancellation.

## The "Dirty Dozen" Payloads (Red Team Test Cases)

1. **Identity Spoofing**: Attempt to create a document in `admins` collection as a non-authenticated user.
2. **Identity Spoofing**: Attempt to update another user's profile or status (not applicable here as it is admin-only).
3. **Identity Spoofing**: Attempt to create an order with a fake `request.auth.uid` if we had user-bound orders (this app is admin-only, so anyone with admin access can create any order).
4. **State Shortcutting**: Attempt to update an order status directly to `completed` without decreasing stock (this is handled in logic, but rules should ensure atomicity if using `existsAfter`).
5. **Resource Poisoning**: Attempt to create a product with a 1MB string as name.
6. **Resource Poisoning**: Attempt to create an item with an extremely large quantity (negative or > 10000).
7. **Bypass Master Gate**: Attempt to delete a product that has pending orders (if we had that constraint).
8. **Shadow Field Injection**: Attempt to create a product with an `isVerified: true` field not in schema.
9. **Timestamp Spoofing**: Attempt to set `createdAt` to a date in the past.
10. **Admin Escalation**: Attempt to add own UID to `admins` collection.
11. **PII Leak**: Attempt to list all `orders` without authentication.
12. **Terminal State Break**: Attempt to change a `cancelled` order back to `pending`.

## Test Runner (firestore.rules.test.ts)

```typescript
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from "firebase/firestore";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "admin-portal-test",
    firestore: {
      rules: fs.readFileSync("firestore.rules", "utf8"),
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe("Admin Portal Security Rules", () => {
  const adminAuth = { uid: "admin_user", email: "butchh246@gmail.com", email_verified: true };
  const strangerAuth = { uid: "stranger", email: "stranger@gmail.com", email_verified: true };

  it("should deny access to strangers", async () => {
    const strangerDb = testEnv.authenticatedContext(strangerAuth.uid, { email: strangerAuth.email, email_verified: true }).firestore();
    await assertFails(getDoc(doc(strangerDb, "products/p1")));
  });

  it("should allow admin to manage products", async () => {
    // Setup admin in DB
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "admins/admin_user"), { email: adminAuth.email });
    });

    const adminDb = testEnv.authenticatedContext(adminAuth.uid, { email: adminAuth.email, email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(adminDb, "products/p1"), {
      name: "iPhone 15 Case",
      originalPrice: 15000,
      discountPrice: 15000,
      stock: 10,
      category: "Ph Cover",
      createdAt: new Date(),
    }));
  });

  it("should prevent shadow field injection in products", async () => {
    const adminDb = testEnv.authenticatedContext(adminAuth.uid, { email: adminAuth.email, email_verified: true }).firestore();
    await assertFails(setDoc(doc(adminDb, "products/p2"), {
      name: "iPhone 15 Case",
      originalPrice: 15000,
      discountPrice: 15000,
      stock: 10,
      category: "Ph Cover",
      createdAt: new Date(),
      extraField: "hack"
    }));
  });
});
```
