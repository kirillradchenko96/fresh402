// Modular customer SDK foundation. No backend imports, wallet access or network work on import.
export {BudgetGuard} from './budget.ts';
export type {BudgetPolicy,Spend} from './budget.ts';
export {EvidenceCache,recommendRefresh} from './cache.ts';
export type {CacheIdentity,CachedEvidence} from './cache.ts';
export {createAgentBindings} from './agent-tools.ts';
export type {AgentToolOptions,AgentBinding,AgentInvocation} from './agent-tools.ts';
export {CreditSession} from './credit-session.ts';
export type {CreditSessionPolicy,CreditService} from './credit-session.ts';
export {createProductionClient,PRODUCTION_ORIGIN,PRODUCTION_RECIPIENT} from './production.ts';
export {compareFeedEntries} from './feeds.ts';
export type {FeedSnapshot} from './feeds.ts';
export {summarizeContractImpact} from './contracts.ts';
export type {UsedOperation} from './contracts.ts';
export {Fresh402Client,ApiError,PaymentRequired,PendingPayment,signerFromX402Client,syncDocumentation} from '../knowledge-base/client.ts';
export type {Operation,Signer} from '../knowledge-base/client.ts';
export {PrepaidClient,PendingPrepaid} from '../knowledge-base/prepaid.ts';
export type {PrepaidRequest} from '../knowledge-base/prepaid.ts';
export {CustomerClient} from '../knowledge-base/onboarding.ts';
export {validateSolanaOwnershipChallenge} from '../knowledge-base/onboarding.ts';
export {prepareSolanaFundingAuthorization} from '../knowledge-base/funding.ts';
export {SOLANA_NETWORK,SOLANA_USDC,SOLANA_MERCHANT,SOLANA_CDP_FEE_PAYER} from '../knowledge-base/payment-networks.ts';
export type {PaymentNetwork} from '../knowledge-base/payment-networks.ts';
export {prepareMachineTrialChallenge,claimMachineTrialKey} from '../knowledge-base/machine-trial.ts';

export {SERVER_WORKFLOWS,isServerWorkflow,serverWorkflowPath,serverWorkflowPrepaidPath} from '../knowledge-base/workflow-products.ts';
export type {ServerWorkflow,ServerWorkflowInputs,ServerWorkflowResult,WorkflowScope,WorkflowChainSelection} from '../knowledge-base/workflow-products.ts';
export type {WebsiteCondition,BaseCondition,CrossCondition,ConsumerOperation,WorkflowAssessment,ConsumerReview,DecisionStatus,RecordThreshold} from '../knowledge-base/workflow-products.ts';
