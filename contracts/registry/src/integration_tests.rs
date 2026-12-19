/// # Registry Contract — Integration Tests (#654)
///
/// Covers TEE hash approval lifecycle, provider registration and blacklisting,
/// multi-sig governance, and event emission.
#[cfg(test)]
mod registry_integration_tests {
    use crate::{RegistryContract, RegistryContractClient};
    use soroban_sdk::{
        testutils::{Address as _, Events, Ledger as _},
        Address, BytesN, Env, Vec,
    };

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    fn make_env() -> Env {
        Env::default()
    }

    fn hash(env: &Env, byte: u8) -> BytesN<32> {
        BytesN::from_array(env, &[byte; 32])
    }

    /// Deploy and initialize a registry contract.
    /// Returns (client, admin_address).
    fn setup(env: &Env) -> (Address, RegistryContractClient<'_>) {
        env.mock_all_auths();
        let cid = env.register_contract(None, RegistryContract);
        let client = RegistryContractClient::new(env, &cid);
        let admin = Address::generate(env);
        let provenance = Address::generate(env);
        client.init(&admin, &provenance);
        (admin, client)
    }

    // -----------------------------------------------------------------------
    // Init — double-init rejected
    // -----------------------------------------------------------------------

    #[test]
    fn test_double_init_panics() {
        let env = make_env();
        let (_, client) = setup(&env);
        let admin2 = Address::generate(&env);
        let provenance2 = Address::generate(&env);
        let result = client.try_init(&admin2, &provenance2);
        assert!(result.is_err(), "second init must panic");
    }

    // -----------------------------------------------------------------------
    // TEE hash — add and verify
    // -----------------------------------------------------------------------

    #[test]
    fn test_add_tee_hash_makes_it_approved() {
        let env = make_env();
        let (_, client) = setup(&env);
        let tee = hash(&env, 0xAB);

        assert!(
            !client.is_tee_hash_approved(&tee),
            "unknown hash must not be approved"
        );

        client.add_tee_hash(&tee);
        assert!(
            client.is_tee_hash_approved(&tee),
            "hash must be approved after add_tee_hash"
        );
    }

    // -----------------------------------------------------------------------
    // TEE hash — rotation invalidates the old hash
    // -----------------------------------------------------------------------

    #[test]
    fn test_rotate_tee_hash_invalidates_old_and_approves_new() {
        let env = make_env();
        let (_, client) = setup(&env);
        let old = hash(&env, 0x01);
        let new = hash(&env, 0x02);

        client.add_tee_hash(&old);
        assert!(client.is_tee_hash_approved(&old));

        client.rotate_tee_hash(&old, &new);

        assert!(
            !client.is_tee_hash_approved(&old),
            "old hash must not be approved after rotation"
        );
        assert!(
            client.is_tee_hash_approved(&new),
            "new hash must be approved after rotation"
        );
    }

    // -----------------------------------------------------------------------
    // TEE hash — expired hash is not approved
    // -----------------------------------------------------------------------

    #[test]
    fn test_expired_tee_hash_is_not_approved() {
        let env = make_env();
        let (_, client) = setup(&env);
        let tee = hash(&env, 0xCC);

        client.add_tee_hash(&tee);
        assert!(client.is_tee_hash_approved(&tee));

        // Advance ledger time past the 180-day validity window
        // (TEE_HASH_VALIDITY = 180 * 86400 = 15_552_000 seconds)
        env.ledger().with_mut(|l| {
            l.timestamp += 16_000_000; // > 180 days
        });

        assert!(
            !client.is_tee_hash_approved(&tee),
            "expired TEE hash must not be approved"
        );
    }

    // -----------------------------------------------------------------------
    // Provider — register, check, blacklist
    // -----------------------------------------------------------------------

    #[test]
    fn test_add_provider_makes_it_registered() {
        let env = make_env();
        let (_, client) = setup(&env);
        let provider_key = hash(&env, 0x10);

        assert!(
            !client.is_provider(&provider_key),
            "unknown provider must not be registered"
        );

        client.add_provider(&provider_key);
        assert!(
            client.is_provider(&provider_key),
            "provider must be registered after add_provider"
        );
    }

    #[test]
    fn test_blacklist_provider_removes_approval() {
        let env = make_env();
        let (_, client) = setup(&env);
        let provider_key = hash(&env, 0x20);

        client.add_provider(&provider_key);
        assert!(client.is_provider_authorized(&provider_key));

        client.blacklist_provider(&provider_key, &1u32);

        assert!(client.is_blacklisted(&provider_key));
        assert!(
            client.try_is_provider_authorized(&provider_key).is_err(),
            "blacklisted provider must not be authorized"
        );
    }

    // -----------------------------------------------------------------------
    // Events — add_tee_hash emits an event
    // -----------------------------------------------------------------------

    #[test]
    fn test_add_tee_hash_emits_event() {
        let env = make_env();
        let (_, client) = setup(&env);
        let tee = hash(&env, 0x55);

        client.add_tee_hash(&tee);

        let events = env.events().all();
        assert!(
            !events.is_empty(),
            "at least one event must be emitted on add_tee_hash"
        );
    }

    // -----------------------------------------------------------------------
    // Multiple TEE hashes — all independently approved
    // -----------------------------------------------------------------------

    // -----------------------------------------------------------------------
    // Invariant fuzz tests (#968) live in `invariant_fuzz_tests.rs`
    // -----------------------------------------------------------------------

    #[test]
    fn test_multiple_tee_hashes_are_independently_tracked() {
        let env = make_env();
        let (_, client) = setup(&env);

        let mut hashes = Vec::new(&env);
        for b in 1u8..=5 {
            hashes.push_back(hash(&env, b));
        }
        for i in 0..hashes.len() {
            client.add_tee_hash(&hashes.get(i).unwrap());
        }

        for i in 0..hashes.len() {
            assert!(
                client.is_tee_hash_approved(&hashes.get(i).unwrap()),
                "every registered hash must be approved"
            );
        }

        // Rotating hash 0x01 must not affect 0x02..0x05
        client.rotate_tee_hash(&hashes.get(0).unwrap(), &hash(&env, 0xAA));
        for i in 1..hashes.len() {
            assert!(
                client.is_tee_hash_approved(&hashes.get(i).unwrap()),
                "non-rotated hashes must remain approved"
            );
        }
    }

    // -----------------------------------------------------------------------
    // Read-only operations (#1078) — empty registry state
    // -----------------------------------------------------------------------

    #[test]
    fn test_read_only_ops_on_empty_registry() {
        let env = make_env();
        let (_, client) = setup(&env);

        // No TEE hashes registered yet.
        let tee = hash(&env, 0xE1);
        assert!(
            !client.is_tee_hash_approved(&tee),
            "empty registry must report no approved TEE hashes"
        );

        // No providers registered yet.
        let provider_key = hash(&env, 0xE2);
        assert!(
            !client.is_provider(&provider_key),
            "empty registry must report no registered providers"
        );
        assert!(
            !client.is_blacklisted(&provider_key),
            "empty registry must report no blacklisted providers"
        );
        assert!(
            client.try_is_provider_authorized(&provider_key).is_err(),
            "unknown provider must not be authorized"
        );

        // No applications registered yet.
        let app_id = 1u32;
        assert!(
            client.try_get_application(&app_id).is_err(),
            "empty registry must not return an application record"
        );
    }

    // -----------------------------------------------------------------------
    // Read-only operations (#1078) — populated registry state
    // -----------------------------------------------------------------------

    #[test]
    fn test_read_only_ops_on_populated_registry() {
        let env = make_env();
        let (_, client) = setup(&env);

        // Approved TEE hash.
        let tee = hash(&env, 0x11);
        client.add_tee_hash(&tee);
        assert!(
            client.is_tee_hash_approved(&tee),
            "approved TEE hash must be reported as approved"
        );

        // Registered provider.
        let provider_key = hash(&env, 0x22);
        client.add_provider(&provider_key);
        assert!(
            client.is_provider(&provider_key),
            "registered provider must be reported as registered"
        );
        assert!(
            client.is_provider_authorized(&provider_key),
            "registered provider must be authorized"
        );
        assert!(
            !client.is_blacklisted(&provider_key),
            "registered provider must not be blacklisted"
        );

        // Approved application with tier assignment.
        let app_id = 7u32;
        let owner = Address::generate(&env);
        client.register_application(&app_id, &owner, &provider_key, &tee);
        client.approve_application(&app_id);

        let app = client
            .get_application(&app_id)
            .expect("approved application must be readable");
        assert_eq!(app.id, app_id, "application id must round-trip");
        assert_eq!(
            app.owner, owner,
            "application owner must round-trip"
        );
        assert_eq!(
            app.provider_key, provider_key,
            "application provider key must round-trip"
        );
        assert_eq!(
            app.tee_hash, tee,
            "application TEE hash must round-trip"
        );
        assert!(
            app.approved,
            "approved application must report approved == true"
        );
        assert_eq!(
            app.tier,
            client.get_application_tier(&app_id),
            "tier read must match the stored application tier"
        );
    }

    // -----------------------------------------------------------------------
    // Read-only operations (#1078) — unavailable records
    // -----------------------------------------------------------------------

    #[test]
    fn test_read_only_ops_for_unavailable_records() {
        let env = make_env();
        let (_, client) = setup(&env);

        // Unknown provider key.
        let unknown_provider = hash(&env, 0x99);
        assert!(
            !client.is_provider(&unknown_provider),
            "unknown provider key must not be registered"
        );
        assert!(
            client.try_is_provider_authorized(&unknown_provider).is_err(),
            "unknown provider key must not be authorized"
        );

        // Unknown application id.
        let unknown_app = 4242u32;
        assert!(
            client.try_get_application(&unknown_app).is_err(),
            "unknown application id must not resolve to a record"
        );

        // Blacklisted provider.
        let blacklisted = hash(&env, 0x77);
        client.add_provider(&blacklisted);
        client.blacklist_provider(&blacklisted, &1u32);
        assert!(
            client.is_blacklisted(&blacklisted),
            "blacklisted provider must be reported as blacklisted"
        );
        assert!(
            client.try_is_provider_authorized(&blacklisted).is_err(),
            "blacklisted provider must not be authorized"
        );

        // Expired TEE hash.
        let expired = hash(&env, 0x88);
        client.add_tee_hash(&expired);
        assert!(client.is_tee_hash_approved(&expired));
        env.ledger().with_mut(|l| {
            l.timestamp += 16_000_000; // > 180 days
        });
        assert!(
            !client.is_tee_hash_approved(&expired),
            "expired TEE hash must not be reported as approved"
        );
    }
}
