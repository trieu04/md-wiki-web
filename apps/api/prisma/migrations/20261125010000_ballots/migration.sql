-- Trust labels v2 (D-254): confirm/reject ballots are attestations of two new kinds.
ALTER TYPE "AttestationKind" ADD VALUE IF NOT EXISTS 'confirm';
ALTER TYPE "AttestationKind" ADD VALUE IF NOT EXISTS 'reject';
