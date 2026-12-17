# Spesifikasi Keamanan Firestore (EDUCONTENT STUDIO)

## 1. Invarian Data
1. Semua koleksi aplikasi berada di bawah ruang kerja pribadi `/users/{userId}/...` dan hanya dapat diakses oleh pemilik akun terverifikasi (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Setiap subkoleksi mewajibkan keberadaan dokumen induk `/users/{userId}` melalui pemeriksaan `exists(...)` (Master Gate).
3. Setiap dokumen subkoleksi wajib memiliki `ownerId == request.auth.uid` yang tidak dapat diubah setelah dibuat.
4. Semua timestamp (`createdAt`, `updatedAt`) wajib menggunakan `request.time` dari server (`createdAt` bersifat immutable setelah dibuat).
5. Tidak ada akses `list` terbuka; setiap operasi `list` mewajibkan `isOwner(userId)` dan evaluasi `resource.data.ownerId == request.auth.uid`.
6. Semua string dibatasi panjang maksimumnya (`size() <= MAX`), semua ID divalidasi dengan `^[a-zA-Z0-9_\-]+$`, dan seluruh daftar array dibatasi jumlah elemennya.

## 2. The "Dirty Dozen" Payloads (12 Serangan yang Wajib Ditolak)
1. **Cross-Tenant Read/Write**: Pengguna B mencoba membaca atau menulis `/users/{userA}/ideas/{ideaId}` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Pengguna dengan `email_verified: false` mencoba membuat dokumen `/users/{uid}` -> `PERMISSION_DENIED`.
3. **Owner Hijacking on Create**: Pengguna membuat ide dengan `ownerId` milik pengguna lain -> `PERMISSION_DENIED`.
4. **Owner Mutation on Update**: Pengguna mengubah `ownerId` pada dokumen yang sudah ada -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Pengguna menyisipkan field tak terdaftar (`isAdmin: true`, `quotaBypass: true`) saat create atau update -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Pengguna menulis dokumen dengan ID mengandung karakter terlarang atau panjang > 128 karakter (`../admin` atau string 1KB) -> `PERMISSION_DENIED`.
7. **Timestamp Forgery (Create)**: Pengguna mengirim `createdAt` manual dari klien alih-alih `serverTimestamp()` -> `PERMISSION_DENIED`.
8. **Immutable CreatedAt Tampering (Update)**: Pengguna mengubah nilai `createdAt` saat melakukan pembaruan -> `PERMISSION_DENIED`.
9. **Oversized String / Denial of Wallet**: Pengguna mengirim string 100KB ke field `title` yang dibatasi maksimal 200 karakter -> `PERMISSION_DENIED`.
10. **Unbounded Array Attack**: Pengguna mengirim array berisi 50 elemen ke `relevantMaterials` (batas maks 15) -> `PERMISSION_DENIED`.
11. **Invalid Enum Status**: Pengguna mengisi `plannerItems.status` dengan nilai di luar allowlist (`"HackedStatus"`) -> `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: Pengguna mencoba menulis ke `/users/{uid}/scripts/{scriptId}` sebelum dokumen induk `/users/{uid}` dibuat -> `PERMISSION_DENIED`.
