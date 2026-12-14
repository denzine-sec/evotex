/* Content taken from the eVoteX design document */
const MODULES=[
 {n:"Voter Registration",p:"Capture voter identity securely and prevent multiple registrations.",f:["National ID and biometric capture (fingerprint / face)","Verification against the government database","Deduplication algorithm","Only hashed identity stored, never raw data"],flow:["Enter ID + info","Biometric scan","Verify with government DB","Hashed record stored"]},
 {n:"Authentication",p:"Make sure only eligible voters can vote, and only once.",f:["Biometric verification","OTP by phone or email","Device fingerprinting (blocks multi-device voting)","Blockchain check: has this user voted?"],flow:["Biometric login","OTP","Device check","Chain lookup","Access granted"]},
 {n:"Voting",p:"Fast, simple vote casting for every user.",f:["Simple one-click UI on mobile and desktop","Vote encrypted before it leaves the device","Confirmation screen with tracking ID","Offline capability that syncs later"],flow:["Select candidate","Encrypt vote","Send to blockchain","Confirmation + ID"]},
 {n:"Blockchain Layer",p:"Immutable, transparent and auditable vote storage.",f:["Permissioned chain (Hyperledger Fabric recommended)","Smart contracts validate, prevent double voting and count","Each block holds encrypted vote, timestamp and previous hash"],flow:["Submit vote","Smart contract validates","Added to ledger","Live count updates"]},
 {n:"Admin & Monitoring",p:"Let election officers monitor the election securely in real time.",f:["Live counts and block verification","Audit logs","AI fraud detection for unusual patterns","Instant result publishing and audit reports"],flow:["Live dashboard","Audit logs","AI alerts","Publish results"]},
 {n:"Physical Integration",p:"No double voting, whether online or offline.",f:["Central database syncs with the physical system","Biometric check at polling stations","Online status blocks offline voting","Offline devices sync when internet returns"],flow:["Register online","Vote online","Status updated","Polling station scan: Denied"]}];
const FEATURES=[["🔐","End-to-end encryption","Votes are encrypted on the device. Only the tallying system can decrypt."],["🎭","Anonymity and privacy","Identity and vote are separated using a token-based voting system."],["📊","Real-time counting","The blockchain updates instantly and the dashboard shows verified counts."],["🚫","Anti-double voting","Biometrics plus a blockchain check block repeat voters immediately."],["🔎","Auditability","Anyone can verify totals and transactions, but not who voted what."],["🏢","Physical integration","Polling station biometric scans respect the online voted status."]];
const STEPS=[["Register","User registers and biometrics are captured."],["Verify","System verifies identity against the national database."],["Log in","User logs in on election day."],["Biometrics","Biometric authentication confirms the person."],["Vote","User selects a candidate and confirms."],["Encrypt","The vote is encrypted on the device."],["Store","Smart contract validates and stores it on the blockchain."],["Count","The vote is counted instantly on the dashboard."],["Lock","Status updated: the voter cannot vote again."]];
const STACK=[["Frontend","React / Flutter for web and mobile with a minimal-click, accessible UI."],["Backend","Node.js or Django/Flask, REST APIs and blockchain node integration."],["Blockchain","Hyperledger Fabric (permissioned) with smart contracts. Alternatives: Ethereum, Polygon."],["Database","PostgreSQL / MongoDB for voter info, voting logs and admin access control."],["Biometrics","Fingerprint SDK (DigitalPersona, SecuGen) and face recognition (OpenCV / AI)."],["Security","AES-256 / RSA, SSL/TLS, JWT sessions and AI anomaly monitoring."]];
const RISKS=[["Internet access","Not everyone has a smartphone or internet. Solution: a hybrid system of online voting plus polling stations."],["Cyber attacks","DDoS and hacking attempts. Solution: distributed servers and cloud protection (AWS / Azure)."],["Trust issues","People may distrust digital voting. Solution: open-source code and public audits."],["Legal approval","Governments control elections. Solution: partnership with the electoral commission."],["Ethics","Privacy protection, data misuse and digital exclusion must be addressed."]];
const ADV=["Zero-knowledge proofs","Smart contracts","Offline voting","AI fraud detection","Voter receipt system","Geo-fencing"];
const DIAGRAMS={"Flow diagram":`[Start]
   v
[Voter Registration]  ID + info -> biometric scan -> verify vs national DB -> hash & store
   v
[Authentication]      biometric + MFA -> has voted? yes: BLOCK / no: continue
   v
[Voting Module]       choose candidate -> encrypt -> submit
   v
[Blockchain Layer]    smart contract validates -> immutable ledger -> live count
   v
[Admin Dashboard]     live counts | audit logs | AI fraud detection
   v
[Public Verification] anyone audits the ledger; voter checks vote hash anonymously
   v
[Results Published]`,"ERD":`[ Voter ]                      [ Vote ]
 voter_id (PK)        1 --- *   vote_id (PK)
 name                  has      voter_id_hash (FK)
 national_id                    encrypted_vote
 biometric_hash                 timestamp
 registration_status            status
                                  *
                                  | monitored_by
                                  1
[ Admin ]  1 --- *  [ Audit_Log ]
 admin_id (PK)  logs  log_id (PK), action, user_id,
 name, role           timestamp, device_info
 access_rights
Votes are encrypted on the blockchain; hashes and metadata live in the DB.`,"Blockchain architecture":`[Voter Device] -- encrypt vote --> [Vote Transaction]
        |
        v
[Blockchain Network (permissioned nodes)]
   Smart contract: check eligibility, check double voting
        |
        v
[Immutable Ledger] -- real-time count, hash & timestamp verification
        |
        v
[Admin Dashboard & Public Audit]
   audit logs (AI fraud detection) | public verification portal`};
