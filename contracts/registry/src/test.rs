#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, LedgerInfo},
    Address, Env,
};

fn setup_env() -> (Env, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    (env, admin, user)
}

fn set_ledger_timestamp(env: &Env, timestamp: u64) {
    env.ledger().set(LedgerInfo {
        timestamp,
        protocol_version: 20,
        sequence_number: 1,
        network_id: Default::default(),
        base_reserve: 10,
        min_temp_entry_ttl: 16,
        min_persistent_entry_ttl: 16,
        max_entry_ttl: 6_312_000,
    });
}

#[test]
fn test_stored_timestamp_comes_from_ledger() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    let ledger_ts: u64 = 1_700_000_000;
    set_ledger_timestamp(&env, ledger_ts);

    client.initialize(&admin);
    client.register(&user);

    // The stored timestamp must equal env.ledger().timestamp().
    let stored = client.get_timestamp(&user);
    assert_eq!(stored, ledger_ts);
    assert_eq!(stored, env.ledger().timestamp());
}

#[test]
fn test_timestamp_interpreted_as_unix_seconds() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    // 2023-11-14T22:13:20Z in Unix seconds.
    let unix_seconds: u64 = 1_700_000_000;
    set_ledger_timestamp(&env, unix_seconds);

    client.initialize(&admin);
    client.register(&user);

    let stored = client.get_timestamp(&user);
    // Sanity: value is in seconds, not milliseconds or nanoseconds.
    assert_eq!(stored, unix_seconds);
    assert!(stored < 10_000_000_000, "timestamp must be seconds, not ms");
}

#[test]
fn test_clock_skew_between_ledger_timestamps() {
    let (env, admin, user_a) = setup_env();
    let user_b = Address::generate(&env);
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    // First registration at an earlier ledger time.
    let earlier: u64 = 1_000_000;
    set_ledger_timestamp(&env, earlier);
    client.register(&user_a);

    // Simulate clock skew: ledger timestamp moves backwards.
    let skewed: u64 = 900_000;
    set_ledger_timestamp(&env, skewed);
    client.register(&user_b);

    // Each stored timestamp reflects the ledger time at registration,
    // even if the ledger clock moved backwards.
    assert_eq!(client.get_timestamp(&user_a), earlier);
    assert_eq!(client.get_timestamp(&user_b), skewed);
}

#[test]
fn test_equal_timestamps_deterministic_ordering() {
    let (env, admin, user_a) = setup_env();
    let user_b = Address::generate(&env);
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    let same_ts: u64 = 1_500_000_000;
    set_ledger_timestamp(&env, same_ts);
    client.register(&user_a);
    client.register(&user_b);

    // Both entries share the same timestamp.
    assert_eq!(client.get_timestamp(&user_a), same_ts);
    assert_eq!(client.get_timestamp(&user_b), same_ts);

    // Ordering is deterministic: insertion order is preserved.
    let order = client.get_registration_order();
    assert_eq!(order.len(), 2);
    assert_eq!(order.get(0).unwrap(), user_a);
    assert_eq!(order.get(1).unwrap(), user_b);
}

#[test]
fn test_timestamp_zero_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    set_ledger_timestamp(&env, 0);
    client.initialize(&admin);
    client.register(&user);

    assert_eq!(client.get_timestamp(&user), 0);
    assert_eq!(env.ledger().timestamp(), 0);
}

#[test]
fn test_timestamp_max_u64_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    let max_ts: u64 = u64::MAX;
    set_ledger_timestamp(&env, max_ts);
    client.initialize(&admin);
    client.register(&user);

    assert_eq!(client.get_timestamp(&user), max_ts);
    assert_eq!(env.ledger().timestamp(), max_ts);
}

#[test]
fn test_timestamp_ordering_across_boundaries() {
    let (env, admin, user_zero) = setup_env();
    let user_max = Address::generate(&env);
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    set_ledger_timestamp(&env, 0);
    client.register(&user_zero);

    set_ledger_timestamp(&env, u64::MAX);
    client.register(&user_max);

    assert_eq!(client.get_timestamp(&user_zero), 0);
    assert_eq!(client.get_timestamp(&user_max), u64::MAX);

    // Deterministic ordering by insertion regardless of timestamp magnitude.
    let order = client.get_registration_order();
    assert_eq!(order.get(0).unwrap(), user_zero);
    assert_eq!(order.get(1).unwrap(), user_max);
}

// ---------------------------------------------------------------------------
// Contract boundary-value tests
//
// Each test exercises the exact documented valid boundary and the immediately
// invalid value, asserting the specific `Error` variant. Assertion messages
// name the constraint and the tested value so failures identify the violated
// constraint.
// ---------------------------------------------------------------------------

#[test]
fn test_blacklist_reason_code_min_boundary() {
// Read-only operation tests: empty registry state
// ---------------------------------------------------------------------------

#[test]
fn test_reads_on_empty_registry() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: minimum reason code.
    let min_reason = MIN_BLACKLIST_REASON;
    client.blacklist(&admin, &user, &min_reason);
    assert!(
        client.is_blacklisted(&user),
        "blacklist reason code at MIN_BLACKLIST_REASON ({min_reason}) must be accepted"
    );

    // Immediately invalid: one below the minimum.
    let invalid_reason = MIN_BLACKLIST_REASON - 1;
    let res = client.try_blacklist(&admin, &user, &invalid_reason);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidBlacklistReason)),
        "blacklist reason code {invalid_reason} is below MIN_BLACKLIST_REASON ({min_reason}) and must fail with InvalidBlacklistReason"
    );
}

#[test]
fn test_blacklist_reason_code_max_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: maximum reason code.
    let max_reason = MAX_BLACKLIST_REASON;
    client.blacklist(&admin, &user, &max_reason);
    assert!(
        client.is_blacklisted(&user),
        "blacklist reason code at MAX_BLACKLIST_REASON ({max_reason}) must be accepted"
    );

    // Immediately invalid: one above the maximum.
    let invalid_reason = MAX_BLACKLIST_REASON + 1;
    let res = client.try_blacklist(&admin, &user, &invalid_reason);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidBlacklistReason)),
        "blacklist reason code {invalid_reason} is above MAX_BLACKLIST_REASON ({max_reason}) and must fail with InvalidBlacklistReason"
    );
}

#[test]
fn test_proposal_id_min_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: minimum proposal id.
    let min_id = MIN_PROPOSAL_ID;
    client.create_proposal(&admin, &user, &min_id);
    assert!(
        client.get_proposal(&min_id).is_some(),
        "proposal id at MIN_PROPOSAL_ID ({min_id}) must be accepted"
    );

    // Immediately invalid: one below the minimum.
    let invalid_id = MIN_PROPOSAL_ID - 1;
    let res = client.try_create_proposal(&admin, &user, &invalid_id);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidProposalId)),
        "proposal id {invalid_id} is below MIN_PROPOSAL_ID ({min_id}) and must fail with InvalidProposalId"
    );
}

#[test]
fn test_proposal_id_max_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: maximum proposal id.
    let max_id = MAX_PROPOSAL_ID;
    client.create_proposal(&admin, &user, &max_id);
    assert!(
        client.get_proposal(&max_id).is_some(),
        "proposal id at MAX_PROPOSAL_ID ({max_id}) must be accepted"
    );

    // Immediately invalid: one above the maximum.
    let invalid_id = MAX_PROPOSAL_ID + 1;
    let res = client.try_create_proposal(&admin, &user, &invalid_id);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidProposalId)),
        "proposal id {invalid_id} is above MAX_PROPOSAL_ID ({max_id}) and must fail with InvalidProposalId"
    );
}

#[test]
fn test_application_id_min_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: minimum application id.
    let min_id = MIN_APPLICATION_ID;
    client.create_application(&user, &min_id);
    assert!(
        client.get_application(&min_id).is_some(),
        "application id at MIN_APPLICATION_ID ({min_id}) must be accepted"
    );

    // Immediately invalid: one below the minimum.
    let invalid_id = MIN_APPLICATION_ID - 1;
    let res = client.try_create_application(&user, &invalid_id);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidApplicationId)),
        "application id {invalid_id} is below MIN_APPLICATION_ID ({min_id}) and must fail with InvalidApplicationId"
    );
}

#[test]
fn test_application_id_max_boundary() {

    // No registrations yet: the registration order is empty.
    let order = client.get_registration_order();
    assert_eq!(order.len(), 0);

    // An unknown address is not registered.
    assert!(!client.is_registered(&user));

    // No TEE hashes or providers have been added.
    assert_eq!(client.get_tee_hashes().len(), 0);
    assert_eq!(client.get_providers().len(), 0);
}

#[test]
fn test_reads_on_uninitialized_registry() {
    let (env, _admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    // Reads on a fresh contract must not panic and must report empty state.
    assert!(!client.is_registered(&user));
    assert_eq!(client.get_registration_order().len(), 0);
}

// ---------------------------------------------------------------------------
// Read-only operation tests: populated registry state
// ---------------------------------------------------------------------------

#[test]
fn test_reads_after_register() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: maximum application id.
    let max_id = MAX_APPLICATION_ID;
    client.create_application(&user, &max_id);
    assert!(
        client.get_application(&max_id).is_some(),
        "application id at MAX_APPLICATION_ID ({max_id}) must be accepted"
    );

    // Immediately invalid: one above the maximum.
    let invalid_id = MAX_APPLICATION_ID + 1;
    let res = client.try_create_application(&user, &invalid_id);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidApplicationId)),
        "application id {invalid_id} is above MAX_APPLICATION_ID ({max_id}) and must fail with InvalidApplicationId"
    );
}

#[test]
fn test_governance_quorum_min_boundary() {
    let (env, admin, _user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    // Valid boundary: minimum quorum.
    let min_quorum = MIN_QUORUM;
    client.set_quorum(&admin, &min_quorum);
    assert_eq!(
        client.get_quorum(),
        min_quorum,
        "quorum at MIN_QUORUM ({min_quorum}) must be accepted"
    );

    // Immediately invalid: one below the minimum.
    let invalid_quorum = MIN_QUORUM - 1;
    let res = client.try_set_quorum(&admin, &invalid_quorum);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidQuorum)),
        "quorum {invalid_quorum} is below MIN_QUORUM ({min_quorum}) and must fail with InvalidQuorum"
    );
}

#[test]
fn test_governance_quorum_max_boundary() {
    assert!(client.is_registered(&user));

    let order = client.get_registration_order();
    assert_eq!(order.len(), 1);
    assert_eq!(order.get(0).unwrap(), user);
}

#[test]
fn test_reads_after_add_tee_hash() {
    let (env, admin, _user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    // Valid boundary: maximum quorum.
    let max_quorum = MAX_QUORUM;
    client.set_quorum(&admin, &max_quorum);
    assert_eq!(
        client.get_quorum(),
        max_quorum,
        "quorum at MAX_QUORUM ({max_quorum}) must be accepted"
    );

    // Immediately invalid: one above the maximum.
    let invalid_quorum = MAX_QUORUM + 1;
    let res = client.try_set_quorum(&admin, &invalid_quorum);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidQuorum)),
        "quorum {invalid_quorum} is above MAX_QUORUM ({max_quorum}) and must fail with InvalidQuorum"
    );
}

#[test]
fn test_governance_threshold_min_boundary() {
    let hash = BytesN::from_array(&env, &[7u8; 32]);
    client.add_tee_hash(&hash);

    let hashes = client.get_tee_hashes();
    assert_eq!(hashes.len(), 1);
    assert_eq!(hashes.get(0).unwrap(), hash);
}

#[test]
fn test_reads_after_add_provider() {
    let (env, admin, _user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    // Valid boundary: minimum threshold.
    let min_threshold = MIN_THRESHOLD;
    client.set_threshold(&admin, &min_threshold);
    assert_eq!(
        client.get_threshold(),
        min_threshold,
        "threshold at MIN_THRESHOLD ({min_threshold}) must be accepted"
    );

    // Immediately invalid: one below the minimum.
    let invalid_threshold = MIN_THRESHOLD - 1;
    let res = client.try_set_threshold(&admin, &invalid_threshold);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidThreshold)),
        "threshold {invalid_threshold} is below MIN_THRESHOLD ({min_threshold}) and must fail with InvalidThreshold"
    );
}

#[test]
fn test_governance_threshold_max_boundary() {
    let (env, admin, _user) = setup_env();
    let provider = Address::generate(&env);
    client.add_provider(&provider);

    let providers = client.get_providers();
    assert_eq!(providers.len(), 1);
    assert_eq!(providers.get(0).unwrap(), provider);
}

#[test]
fn test_reads_after_application_review() {
    let (env, admin, applicant) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    // Valid boundary: maximum threshold.
    let max_threshold = MAX_THRESHOLD;
    client.set_threshold(&admin, &max_threshold);
    assert_eq!(
        client.get_threshold(),
        max_threshold,
        "threshold at MAX_THRESHOLD ({max_threshold}) must be accepted"
    );

    // Immediately invalid: one above the maximum.
    let invalid_threshold = MAX_THRESHOLD + 1;
    let res = client.try_set_threshold(&admin, &invalid_threshold);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidThreshold)),
        "threshold {invalid_threshold} is above MAX_THRESHOLD ({max_threshold}) and must fail with InvalidThreshold"
    );
}

#[test]
fn test_provider_key_length_min_boundary() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: minimum provider key length.
    let min_key = Bytes::from_slice(&env, &vec![b'k'; MIN_PROVIDER_KEY_LEN as usize]);
    client.set_provider_key(&user, &min_key);
    assert_eq!(
        client.get_provider_key(&user),
        min_key,
        "provider key of length MIN_PROVIDER_KEY_LEN ({}) must be accepted",
        MIN_PROVIDER_KEY_LEN
    );

    // Immediately invalid: one byte shorter than the minimum.
    let invalid_len = MIN_PROVIDER_KEY_LEN - 1;
    let short_key = Bytes::from_slice(&env, &vec![b'k'; invalid_len as usize]);
    let res = client.try_set_provider_key(&user, &short_key);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidProviderKey)),
        "provider key of length {invalid_len} is below MIN_PROVIDER_KEY_LEN ({MIN_PROVIDER_KEY_LEN}) and must fail with InvalidProviderKey"
    );
}

#[test]
fn test_provider_key_length_max_boundary() {
    let app_id = client.submit_application(&applicant);
    assert_eq!(client.get_application_status(&app_id), ApplicationStatus::Pending);

    client.review_application(&app_id, &true);
    assert_eq!(client.get_application_status(&app_id), ApplicationStatus::Approved);
}

// ---------------------------------------------------------------------------
// Read-only operation tests: unavailable records
// ---------------------------------------------------------------------------

#[test]
fn test_reads_for_unavailable_records() {
    let (env, admin, user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);
    client.register(&user);

    // Valid boundary: maximum provider key length.
    let max_key = Bytes::from_slice(&env, &vec![b'k'; MAX_PROVIDER_KEY_LEN as usize]);
    client.set_provider_key(&user, &max_key);
    assert_eq!(
        client.get_provider_key(&user),
        max_key,
        "provider key of length MAX_PROVIDER_KEY_LEN ({}) must be accepted",
        MAX_PROVIDER_KEY_LEN
    );

    // Immediately invalid: one byte longer than the maximum.
    let invalid_len = MAX_PROVIDER_KEY_LEN + 1;
    let long_key = Bytes::from_slice(&env, &vec![b'k'; invalid_len as usize]);
    let res = client.try_set_provider_key(&user, &long_key);
    assert_eq!(
        res,
        Err(Ok(Error::InvalidProviderKey)),
        "provider key of length {invalid_len} is above MAX_PROVIDER_KEY_LEN ({MAX_PROVIDER_KEY_LEN}) and must fail with InvalidProviderKey"
    );
}

#[test]
fn test_registration_order_max_boundary() {
    let (env, admin, _user) = setup_env();
    let contract_id = env.register_contract(None, Registry);
    let client = RegistryClient::new(&env, &contract_id);

    client.initialize(&admin);

    // Valid boundary: fill the registration order up to MAX_REGISTRATIONS.
    for _ in 0..MAX_REGISTRATIONS {
        let u = Address::generate(&env);
        client.register(&u);
    }
    assert_eq!(
        client.get_registration_order().len(),
        MAX_REGISTRATIONS,
        "registration order at MAX_REGISTRATIONS ({MAX_REGISTRATIONS}) must be accepted"
    );

    // Immediately invalid: one more registration exceeds the limit.
    let extra = Address::generate(&env);
    let res = client.try_register(&extra);
    assert_eq!(
        res,
        Err(Ok(Error::RegistrationLimitExceeded)),
        "registration number {} exceeds MAX_REGISTRATIONS ({MAX_REGISTRATIONS}) and must fail with RegistrationLimitExceeded",
        MAX_REGISTRATIONS + 1
    );

    // Unknown address: not registered, no timestamp recorded.
    assert!(!client.is_registered(&user));
    assert_eq!(client.get_timestamp(&user), 0);

    // Unknown application id: status lookup reports not found.
    let unknown_id: u64 = 999;
    assert_eq!(client.get_application_status(&unknown_id), ApplicationStatus::NotFound);
}