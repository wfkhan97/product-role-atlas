# Rough fit vs the full matcher

Written by `node evals/rough_fit.mjs --baseline` on 2026-11-28. 66 resumes (44 published samples with a role in the file name), scored over the 64 MBA roles with postings.

| measure | value |
|---|---|
| median Spearman, rough vs full over the 64 roles | 0.79 |
| full matcher's top role in the rough top 5 | 76% |
| full matcher's top role's field in the rough top 3 fields | 77% |
| the sample's own role in the rough top 5 | 64% |
| the sample's own field in the rough top 3 fields | 86% |

| resume | own role | rho | full top role | in rough top 5 | field in top 3 | roles held |
|---|---|---|---|---|---|---|
| course_list.txt |  | 0.79 | product_strategy | no | no |  |
| experienced_pm.txt |  | 0.75 | product_strategy | no | no | product_manager data_analyst |
| experienced_with_coursework.txt |  | 0.83 | procurement | yes | yes | procurement |
| grad_student_new.txt |  | 0.77 | marketing_manager | yes | yes | product_manager marketing_manager |
| pivot_phd_hci.txt |  | 0.83 | data_scientist | yes | yes |  |
| senior_pm_pdf_layout.txt |  | 0.81 | product_manager | no | no | product_manager |
| staff_pm_terse.txt |  | 0.38 | product_strategy | no | no | product_manager |
| template_placeholder_years.txt |  | 0.75 | ldp | no | yes |  |
| bizdev_beamjobs_1.pdf | bizdev | 0.75 | bizdev | yes | yes | bizdev |
| bizops_enhancv_1.txt | bizops | 0.75 | operations_manager | yes | yes | operations_manager |
| brand_manager_beamjobs_2.pdf | brand_manager | 0.89 | market_research | yes | yes | brand_manager market_research |
| business_analytics_resumetemplate_2.pdf | business_analytics | 0.63 | ldp | no | no | data_analyst |
| business_intelligence_resumecat_1.pdf | business_intelligence | 0.85 | business_intelligence | yes | yes | business_intelligence |
| category_manager_resumecat_1.pdf | category_manager | 0.65 | category_manager | yes | yes | category_manager |
| chief_of_staff_resumetemplate_2.docx | chief_of_staff | 0.85 | chief_of_staff | yes | yes | chief_of_staff operations_manager |
| commercial_banking_rm_resumementor_1.txt | commercial_banking_rm | 0.87 | commercial_banking_rm | yes | yes | commercial_banking_rm enterprise_risk |
| compliance_universityofwa_1.pdf | compliance | 0.65 | compliance | yes | yes |  |
| corp_strategy_analyst_resumecat_1.pdf | corp_strategy_analyst | 0.81 | program_manager | yes | yes | corp_strategy_analyst |
| corporate_banking_resumementor_1.txt | corporate_banking | 0.84 | ldp | no | no | financial_manager |
| counsel_stanfordla_2.pdf |  | 0.44 | ib_associate | yes | yes |  |
| customer_success_beamjobs_3.pdf | customer_success | 0.69 | customer_success | yes | yes | customer_success |
| enterprise_risk_careerflowai_1.txt | enterprise_risk | 0.88 | enterprise_risk | yes | yes | enterprise_risk |
| financial_manager_careerflowai_1.txt | financial_manager | 0.91 | financial_manager | yes | yes | financial_manager |
| fpa_beamjobs_1.pdf | fpa | 0.87 | financial_manager | yes | yes | financial_manager |
| general_manager_beamjobs_1.pdf | general_manager | 0.79 | operations_manager | yes | yes | general_manager |
| general_manager_resumebuilderc_3.pdf | general_manager | 0.42 | operations_manager | yes | yes |  |
| growth_manager_beamjobs_1.pdf | growth_manager | 0.78 | demand_gen | yes | yes | growth_manager demand_gen |
| hr_manager_beamjobs_2.pdf | hr_manager | 0.88 | hr_manager | yes | yes | hr_manager |
| hr_manager_universityofrh_1.pdf | hr_manager | 0.90 | recruiter | yes | yes |  |
| ib_associate_resumetemplate_2.docx | ib_associate | 0.83 | ib_associate | yes | yes | ib_associate |
| investment_manager_resumebuilderc_1.pdf | investment_manager | 0.91 | investment_manager | yes | yes | investment_manager |
| ldp_resumebuilderc_1.pdf | ldp | 0.50 | ldp | no | no | bizdev |
| ldp_tulaneuniversi_2.pdf | ldp | 0.80 | program_manager | no | no | program_manager strategic_finance |
| management_consultant_beamjobs_1.pdf | management_consultant | 0.84 | management_consultant | yes | no | management_consultant |
| management_consultant_resumetemplate_1.pdf | management_consultant | 0.87 | corp_strategy_analyst | yes | yes |  |
| marketing_manager_beamjobs_2.pdf | marketing_manager | 0.77 | marketing_manager | yes | yes | marketing_manager |
| marketing_manager_unckenanflagle_1.pdf | marketing_manager | 0.85 | ldp | yes | yes | marketing_manager financial_manager brand_manager |
| ml_engineer_uhd_1.pdf |  | 0.85 | data_scientist | yes | yes | data_analyst |
| opex_enhancv_1.txt | opex | 0.75 | opex | yes | yes | opex |
| org_dev_resumebuilderc_1.docx | org_dev | 0.79 | org_dev | yes | yes |  |
| pe_associate_beamjobs_1.pdf | pe_associate | 0.84 | ib_associate | yes | yes | pe_associate ib_associate |
| pm_beamjobs_3.pdf |  | 0.56 | ldp | yes | yes | product_manager |
| pm_resumecat_1.pdf |  | 0.71 | product_strategy | no | no | product_manager |
| pm_resumetemplate_4.docx |  | 0.74 | product_manager | no | no | product_manager |
| pmm_resumecat_1.pdf | pmm | 0.77 | pmm | yes | yes | pmm |
| procurement_resumetemplate_2.pdf | procurement | 0.90 | financial_manager | yes | yes |  |
| product_designer_drexel_1.pdf |  | 0.79 | digital_transformation | yes | yes |  |
| product_ops_beamjobs_1.pdf |  | 0.76 | product_manager | no | no | product_manager |
| product_owner_beamjobs_2.pdf |  | 0.54 | implementation | yes | yes |  |
| product_owner_resumetemplate_2.docx |  | 0.51 | product_manager | no | no | product_manager |
| program_manager_cultivatedcult_1.pdf | program_manager | 0.78 | program_manager | yes | yes | program_manager |
| re_acquisitions_adventuresincr_1.docx | re_acquisitions | 0.76 | ldp | no | yes |  |
| re_asset_manager_resumebuilderc_1.pdf | re_asset_manager | 0.95 | financial_manager | yes | yes | financial_manager |
| sales_manager_beamjobs_2.pdf | sales_manager | 0.69 | sustainability | no | no | sales_manager |
| security_engineer_collin_1.pdf |  | 0.77 | fraud_risk | yes | yes |  |
| security_engineer_stevenson_1.pdf |  | 0.68 | general_manager | yes | yes |  |
| software_engineer_calpolyslo_6.pdf |  | 0.94 | data_scientist | yes | yes |  |
| software_engineer_umdclarks_1.pdf |  | 0.91 | program_manager | no | yes | general_manager program_manager treasury recruiter project_manager |
| strategic_sourcing_enhancv_1.txt | strategic_sourcing | 0.84 | procurement | yes | yes | strategic_sourcing procurement |
| strategy_manager_resumecat_1.pdf | strategy_manager | 0.83 | management_consultant | yes | yes | management_consultant |
| supply_chain_resumetemplate_4.txt | supply_chain | 0.74 | supply_chain | yes | yes | supply_chain |
| tech_strategy_resumebuilderc_3.pdf | tech_strategy | 0.93 | project_manager | yes | yes |  |
| tpm_beamjobs_2.pdf |  | 0.91 | general_manager | yes | yes |  |
| transformation_beamjobs_1.pdf | transformation | 0.63 | org_dev | yes | no | org_dev |
| transformation_resumementor_1.txt | transformation | 0.85 | opex | yes | yes | transformation opex operations_manager project_manager |
| vc_associate_financialedget_1.pdf | vc_associate | 0.92 | corp_dev | yes | yes |  |
