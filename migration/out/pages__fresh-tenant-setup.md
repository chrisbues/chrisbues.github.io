These are the steps I typically take to set up a fresh M365 E5 tenant.

> **Info: Work in Progress —** This is very much a continuous work in progress. I publish changes as I go. Screenshots might be out of date.

> **Warning: Use at your own risk —** These are my personal steps. This should not be construed as official guidance. Always refer to the official Microsoft documentation available at [learn.microsoft.com](https://learn.microsoft.com/)

## Entra

### Entra Cloud Sync

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_Connect_Provisioning/AADConnectMenuBlade/~/GetStarted)  [📘 Docs](https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/tutorial-single-forest)

Cloud Sync is the lightweight replacement for AAD Connect. Follow the instructions in the Docs link for a step-by-step example for a single forest install.

### Emergency Access Accounts

Follow the current recommendations [here](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access) to set up two EEAs.

### Hybrid Cloud Trust

[📘 Docs](https://docs.microsoft.com/en-us/azure/active-directory/authentication/howto-authentication-passwordless-security-key-on-premises#example-4-prompt-for-cloud-credentials-using-modern-authentication)

Create EntraID Kerberos Server

```powershell
# Install the AzureADHybridAuthenticationManagement module
Install-Module -Name AzureADHybridAuthenticationManagement -AllowClobber

# Specify the on-premises Active Directory domain. A new Azure AD
# Kerberos Server object will be created in this Active Directory domain.
$domain = "contoso.com"

# Enter a UPN of an Azure Active Directory global administrator
$userPrincipalName = "admin@contoso.com"

# Enter a domain administrator username and password.
$domainCred = Get-Credential

# Create the new Azure AD Kerberos Server object in Active Directory
# and then publish it to Azure Active Directory.
# Open an interactive sign-in prompt with given username to access the Azure AD.
Set-AzureADKerberosServer -Domain $domain -UserPrincipalName $userPrincipalName -DomainCredential $domainCred

# Verify server
Get-AzureADKerberosServer -Domain $domain -DomainCredential $domainCred -UserPrincipalName $userPrincipalName

Id                 : 17530
UserAccount        : CN=krbtgt_AzureAD,CN=Users,DC=contoso,DC=com
ComputerAccount    : CN=AzureADKerberos,OU=Domain Controllers,DC=contoso,DC=com
DisplayName        : krbtgt_17530
DomainDnsName      : contoso.com
KeyVersion         : 27591
KeyUpdatedOn       : 10/13/2022 9:23:43 PM
KeyUpdatedFrom     : CONTOSO-DC-01.contoso.com
CloudDisplayName   : krbtgt_17530
CloudDomainDnsName : contoso.com
CloudId            : 17530
CloudKeyVersion    : 27591
CloudKeyUpdatedOn  : 10/13/2022 9:23:43 PM
CloudTrustDisplay  :
```

### Device Settings

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_Devices/DevicesMenuBlade/~/DeviceSettings/menuId/Overview)

- Disable adding GA to local admin.

![Screenshot of Microsoft Entra join and registration settings webpage with various toggles and options.](/_emdash/api/media/file/01M8FCDFQX78B4B2M80B6FBT9T.png)

### App Registrations

#### MS Graph PowerShell SDK

To enable use of the [MS Graph PowerShell SDK](https://learn.microsoft.com/en-us/powershell/microsoftgraph/?view=graph-powershell-1.0), create an app registration for app-only for use with the SDK.

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade/quickStartType~/null/sourceType/Microsoft_AAD_IAM)

**1.** Create the app registration.

![Screenshot of a registration form for an application, with fields for name, account type selection, and redirect URI.](/_emdash/api/media/file/01M8FCDGEE8XAB3K67MPNNB9R3.png)

**2.** Grant application permissions for Microsoft Graph that are necessary for your use cases.

**3.** I prefer to do app consent cert-based authentication. Here's a couple of links explaining the process:

1. [How to use Connect-MgGraph - All Options — LazyAdmin](https://lazyadmin.nl/powershell/connect-mggraph/#certificate-based)
1. [Use app-only authentication with the Microsoft Graph PowerShell SDK | Microsoft Learn](https://learn.microsoft.com/en-us/powershell/microsoftgraph/app-only?view=graph-powershell-1.0)

### Identity Protection

#### Self Service Password Reset

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/PasswordResetMenuBlade/~/Properties/fromNav/)  [📘 Docs](https://learn.microsoft.com/en-us/entra/identity/authentication/howto-sspr-deployment)

- Enable Self service password reset
    - Target a group that excludes service accounts. Easiest way to do this is with a dynamic group. Example rule: `(user.displayName -ne "On-Premises Directory Synchronization Service Account") and (user.userPrincipalName -notStartsWith "svc")`
- Enable Password writeback in On-premises integration

![Screenshot of password management settings in a software interface.](/_emdash/api/media/file/01M8FCKXZF1N0PHRF9D0VSPPK1.png)

#### Authentication Methods

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/AuthenticationMethodsMenuBlade/~/AdminAuthMethods)  [📘 Docs](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-methods)

##### Policies

For methods, enable

- Passkeys
- Authenticator

![Screenshot of a software configuration page for Microsoft Authenticator options settings.](/_emdash/api/media/file/01M8FCKZHRGR23CJKNVMMZ3RVB.png)

- Temporary Access Pass

##### Authentication Methods Migration

Optional - may not be necessary in newer tenants. If you see Migration status: Complete, you can skip this.

![](/_emdash/api/media/file/01M8FCDJ4GVETJKQHP7TQ51PYX.png)

- Disable verification options in the [legacy MFA settings portal](https://account.activedirectory.windowsazure.com/usermanagement/mfasettings.aspx)

![Interface showing user authentication options: phone call, SMS, app notification, and code verification.](/_emdash/api/media/file/01M8FCDJM88M4F7NQ0S6HHG8MY.png)

- Disable Authentication methods in [SSPR Authentication Methods](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/PasswordResetMenuBlade/~/AuthenticationMethods/fromNav/Identity)

![User authentication setup interface with options for mobile app, email, and phone methods.](/_emdash/api/media/file/01M8FCDK4QERPYMA4NJH8W20ZK.png)

- Migrate to the [Converged Authentication Methods Policy](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/AuthenticationMethodsMenuBlade/~/AdminAuthMethods)

![Manage migration dialog box with options for pre-migration, in progress, and complete.](/_emdash/api/media/file/01M8FCDKMS88YME45W8JZJ2PN1.png)

### User Settings

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_UsersAndTenants/UserManagementMenuBlade/~/UserSettings/menuId/)

- Toggle Off
    - Users can register Applications
    - Show keep user signed in
- Toggle On
    - Restrict non-admin users from creating tenants
    - Restrict access to Entra ID administration portal

![Administrative interface settings for user role permissions, guest access, and linked account options.](/_emdash/api/media/file/01M8FCM15GJ0A7VJH7GTK9N2A5.png)

### User Feature Settings

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/FeatureSettingsBlade)

- Select All for Users can use preview features for My Apps

### External Collaboration Settings

🔗 [Portal](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/CompanyRelationshipsMenuBlade/~/Settings)

- Change guest invite settings to `Member users and users assigned to specific admin roles can invite guest users including guests with member permissions`

![](/_emdash/api/media/file/01M8FCM2PXCGXYW2M21VR12B2V.png)

### Device Settings

#### Cloud LAPS

[🔗 Portal](https://portal.azure.com/#view/Microsoft_AAD_Devices/DevicesMenuBlade/~/DeviceSettings/menuId~/null)  [📘 Docs](https://learn.microsoft.com/en-us/mem/intune/protect/windows-laps-overview)

- Enable LAPS

![Option to enable Microsoft Entra LAPS with 'Yes' and 'No' buttons, 'Yes' highlighted.](/_emdash/api/media/file/01M8FCDMZXVZR0V3Y37V2SQV52.png)

#### Enterprise State Roaming

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_AAD_Devices/DevicesMenuBlade/~/RoamingSettings/menuId/Devices)

- Enable Enterprise State Roaming

![Enterprise State Roaming settings page on a Microsoft Entra ID interface, with options to save or discard changes.](/_emdash/api/media/file/01M8FCM474G6FM1TAMQHNDBT0G.png)

### Identity Protection

#### Multifactor authentication registration policy

- Create a EntraID group called Service Accounts, add any service accounts that should be excluded from MFA registration
- Enable the policy, targeting all users and excluding the group you just created.

![Multifactor authentication registration policy interface with user inclusion/exclusion controls and policy enforcement toggle.](/_emdash/api/media/file/01M8FCMB3DWXR1R72JM7MJYK1D.png)

### Diagnostic Settings

[🔗 Portal](https://portal.azure.com/#view/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/~/DiagnosticSettings)  [📘 Docs](https://learn.microsoft.com/en-us/azure/azure-monitor/essentials/diagnostic-settings)

Prior to doing so, create a Log Analytics workspace and add Sentinel to it.

- Enable all diagnostic settings to log to your Sentinel log analytics workspace

![Interface of Azure diagnostic setting for log categories and destination details.](/_emdash/api/media/file/01M8FCDPD3WW7KTX355J6E9TMW.png)

### Global Secure Access

[🔗 Portal](https://entra.microsoft.com/#view/Microsoft_Azure_Network_Access/Welcome.ReactView)  [📘 Docs](https://learn.microsoft.com/en-us/entra/global-secure-access/)

#### Enable GSA

Click Activate to enable GSA in your tenant

![Web interface showing steps for activating Global Secure Access with icons, buttons, and links.](/_emdash/api/media/file/01M8FCDQ209EYTZT0GSHT7T9VC.png)

#### Internet Access

**1.** Enable the [Microsoft Profile](https://entra.microsoft.com/#view/Microsoft_Azure_Network_Access/ForwardingProfile.ReactView)

![Interface with traffic profiles for Microsoft and Internet access, including policy and user assignment options.](/_emdash/api/media/file/01M8FCDQRVSDMPF64QZY31EWW3.png)

**2.** Download the [GSA Client](https://entra.microsoft.com/#view/Microsoft_Azure_Network_Access/Clients.ReactView) and deploy to Windows devices.

## Intune

### Tenant Administration Settings

#### Windows Data Connector

[🔗Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/TenantAdminConnectorsMenu/~/windowsDataConnector)

![UI settings for Windows data and license verification with toggles set to 'On'.](/_emdash/api/media/file/01M8FCDRCB8TDTS2V4QYYXGA82.png)

#### Defender for Endpoint Connector

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/TenantAdminConnectorsMenu/~/windowsDefenderATP)

You need to enable the Defender side first.

![](/_emdash/api/media/file/01M8FCDS58S4DYH31Z7RT0FHV4.png)

#### Windows Autopatch

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/TenantAdminMenu/~/windowsAutopatchTenantEnrollment)

[📘 Docs](https://learn.microsoft.com/en-us/windows/deployment/windows-autopatch/)

- Run the prereq check. You'll see an advisory for co-management, this can be safely disregarded.

![](/_emdash/api/media/file/01M8FCME0CTG9MRBEWS91A8QFV.png)

- Grant admin access for Microsoft

![](/_emdash/api/media/file/01M8FCMFGVY3HBE9RFBQA1HBWE.png)

- Provide Admin contact info.
- Add devices to the the default autopatch group `Windows Autopatch Device Registration`
- Wait a few minutes, then ensure the devices show in the Windows Autopatch devices [here](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/DevicesMenu/~/autopatchGroupDevices)
- Put a couple of devices in the Test ring by clicking on the device name, then selecting Device Actions -> Assign Ring. In the flyout, choose the Test ring

![](/_emdash/api/media/file/01M8FCMH3WMTRWWHSZFHEV5A5T.png)

### Applications

[🔗 Portal](https://endpoint.microsoft.com/#view/Microsoft_Intune_DeviceSettings/AppsMenu/~/overview)  [📘 Docs](https://learn.microsoft.com/en-us/mem/intune/apps/apps-add)

#### Windows

Add app -> Microsoft 365 Apps for Windows 10 and Later. Assign to all devices.

![](/_emdash/api/media/file/01M8FCMQX11JYSY832WH1XDV3M.png)

![](/_emdash/api/media/file/01M8FCMSEBJFBDVA94YFBNVF0F.png)

### Devices

#### Windows Automatic Enrollment

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/DevicesWindowsMenu/~/windowsEnrollment)

- Set MDM and MAM user scopes to all

![](/_emdash/api/media/file/01M8FCMTYS8AF55K6K40EDKD0B.png)

#### Windows Autopilot

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_Enrollment/DevicePreparationSettings.ReactView/isReactView~/true)

Follow this guide: [Overview for Windows Autopilot device preparation user-driven Microsoft Entra join in Intune | Microsoft Learn](https://learn.microsoft.com/en-us/autopilot/device-preparation/tutorial/user-driven/entra-join-workflow)

Prereqs:

- Create Entra Groups
    - Automatic Enrolment Set
    - Enrolled devices. Windows Autopilot device preparation devices
        - Set App ID f1346770-5b25-470b-88bd-d5744ab7952c as the owner.
        - Targeted Users - Windows Autopilot device preparation users
- Create/update an Office deployment, target the device group created above.

Create a device prep policy

![](/_emdash/api/media/file/01M8FCN250MHKS1H5HV04JN343.png)

#### iOS Enrollment

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/DevicesIosMenu/~/iosEnrollment)

User-driven iOS enrollment is a two step process - the push certificate and the enrollment profile.

##### Configure Apple MDM Push Certificate

[📘 Docs](https://learn.microsoft.com/en-us/mem/intune/enrollment/apple-mdm-push-certificate-get)

![](/_emdash/api/media/file/01M8FCN3QZHPGF0H2Y487XZSKK.png)

##### Enrollment Profile

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_Enrollment/UserInitiatedEnrollmentProfilesListBlade)

> **Info: Native iOS enrollment —** There's this nifty-keen [account driven user enrollment](https://learn.microsoft.com/en-us/mem/intune/enrollment/apple-account-driven-user-enrollment) available in iOS 15+, but you'll need a web server to serve up the json file Apple expects.

- Configure an enrollment profile
    - Create a profile that allows user choice of type of device (corporate vs user), target all users.

![](/_emdash/api/media/file/01M8FCN58QT0XFR4S59GN3ZQQ8.png)

##### Supervised iOS Enrollment with Apple Configurator

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_Enrollment/AppleConfiguratorMenuBlade/~/profiles)  [📘 Docs](https://learn.microsoft.com/en-us/mem/intune/enrollment/apple-configurator-enroll-ios)

There are two options for Apple Config profile - with user affinity and without. For testing, enrollment with User Affinity with the Company Portal app mimics how devices might be distributed to end users.

**1.** Create a new Enrollment Profile. On the settings step, select: User affinity: `Enroll with User Affinity` Select where users must authenticate: `Company Portal`

**2.** Export the profile you just created. Copy the URL.

![](/_emdash/api/media/file/01M8FCN6T9CE44KVCNS2YF8AEF.png)

**3.** Create a csv file with the serial numbers of iPads you wish to enroll. `Serial number,device details`

**4.** Upload the csv file in the portal under [Devices](https://intune.microsoft.com/#view/Microsoft_Intune_Enrollment/AppleConfiguratorMenuBlade/~/devices). Assign the profile you just created.

![](/_emdash/api/media/file/01M8FCN8BWVV38BFW2FHAVCM31.png)

**5.** In Apple Configurator, choose Settings -> Servers. Click + to add a server. Add the URL you copied from step 2.

![](/_emdash/api/media/file/01M8FCN9WR9Q6F00XH49GKT0S4.png)

**6.** Connect a device, and at the main screen, click Prepare. Leave the default options unchanged.

![](/_emdash/api/media/file/01M8FCNBG47B28R8MGKC0A3567.png)

**7.** Choose the Intune MDM server defined in Step 5.

![](/_emdash/api/media/file/01M8FCND0R25X9NB9SBCXAG3JB.png)

**8.** Skip Apple Business Manager sign-in if prompted. At the Organization screen select a previous org or create a new one. This is shown in the settings app in iOS.

**9.** Choose to generate a new supervision Identity or reuse an existing one.

**10.** Choose which steps to display in the Setup Assistant. Click Prepare to start the process.

#### Android Enrollment

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/DevicesAndroidMenu/~/androidEnrollment)  [📘 Docs](https://learn.microsoft.com/en-us/mem/intune/fundamentals/deployment-guide-enrollment-android#enable-enrollment-of-android-for-work-devices)

User-driven Android enrollment is a two step process - the managed Google Play account linking  and the enrollment profile.

##### Managed Google Play Account Linking

![Screenshot of Managed Google Play enrollment page.](/_emdash/api/media/file/01M8FCNEKFANANS7WDCMF1PGYT.png)

#### MacOS Enrollment

[🔗 Portal](https://intune.microsoft.com/#view/Microsoft_Intune_DeviceSettings/DevicesMacOsMenu/~/appleEnrollment)  [📘 Docs](https://learn.microsoft.com/en-us/mem/intune/fundamentals/deployment-guide-enrollment-macos)

As with MDE for MacOS, this tends to change, so be sure to check the docs for the most recent steps.

tl;dr

- Create a MacOS enrollment profile [here](https://intune.microsoft.com/#view/Microsoft_Intune_Enrollment/UserInitiatedEnrollmentProfilesListBlade) if you didn't for iOS yet - they're shared between iOS and MacOS.
- Download the Company Portal app for MacOS from [here](https://go.microsoft.com/fwlink/?linkid=853070) and deploy the company portal app as a MacOS LOB app

![](/_emdash/api/media/file/01M8FCNG3TJ4CPCK1VMH0W3PX9.png)

#### MacOS Platform SSO

Use the instructions [here](https://learn.microsoft.com/en-us/mem/intune/configuration/platform-sso-macos) as a guide.

tl;dr

Use the settings below in a config profile to deploy platform sso with the following options:

- Password authentication which syncs the Entra password with the local account password
- Create new users as admins

![](/_emdash/api/media/file/01M8FCE1MAF64RWCKR12DYM07X.png)

### Endpoint security

[🔗 Portal](https://endpoint.microsoft.com/#view/Microsoft_Intune_Workflows/SecurityManagementMenu/~/overview)

#### Windows

- Endpoint Detection and Response
    - Create a new EDR policy targeting Windows. Target all devices.

![](/_emdash/api/media/file/01M8FCNHNR8J19Q46DAZH14PQS.png)

![](/_emdash/api/media/file/01M8FCNK6DTWZBYGRC39FRYHK3.png)

- Antivirus
    - Create a new Microsoft Defender Antivirus profile

![](/_emdash/api/media/file/01M8FCNMW35F61WFGZD3MRJCP3.png)

- Enable Network Protection in Block mode. Target all devices.

![](/_emdash/api/media/file/01M8FCNPDEVYW1B8CJQRVSNM78.png)

#### MacOS

Deploying MDE on MacOS is a multi-step manual process, and changes occasionally. Refer to [Intune-based deployment for Microsoft Defender for Endpoint on Mac - Microsoft Defender for Endpoint | Microsoft Learn](https://learn.microsoft.com/en-us/defender-endpoint/mac-install-with-intune) for the most current steps.

tl;dr

If you want a sample combined deployment, I've combined mobileconfig files here to set the following settings

- AutoUpdate enabled, broad channel
- Network protection set to block
- All other required mobileconfig settings, such as full disk access, etc.
- Deploy the combined profile
    - Create a device configuration profile for macOS devices using a custom template

![](/_emdash/api/media/file/01M8FCNQXRCQ7326B4D6NSYTV4.png)

- For configuration settings, upload the mobileconfig from above. Target device channel.
- Target all MacOS devices
- Deploy MDE
- Deploy the [MDE packageMDE App in Intune](https://intune.microsoft.com/#view/Microsoft_Intune_Apps/AppWizardBlade/appId/00000000-0000-0000-0000-000000000000/appType/MacOSMicrosoftDefenderApp)
- Deploy the Onboarding Package
- Download the MDM/Intune onboarding package from [Defender XDR](https://security.microsoft.com/securitysettings/endpoints/onboarding)

![](/_emdash/api/media/file/01M8FCNYZWVHX7Z7QHWSTP8XXR.png)

- Deploy via Intune as a Custom Config template

![](/_emdash/api/media/file/01M8FCP0J8TA1QJQ59A5ZFASY3.png)

#### Security Baselines

- Create a new Microsoft Defender for Endpoint Baseline policy and target all devices.

![](/_emdash/api/media/file/01M8FCP78Y092J0M43M7B326E5.png)

#### Account Protection (LAPS)

[🔗 Portal](https://endpoint.microsoft.com/#view/Microsoft_Intune_Workflows/SecurityManagementMenu/~/accountprotection)

- Enable LAPS in the portal
- Create a Windows LAPS profile and apply to all devices.

![](/_emdash/api/media/file/01M8FCP8SGA2ACTCNSTQHM3QMS.png)

![](/_emdash/api/media/file/01M8FCPABQTAE636FWYCJ2FSRW.png)

## M365 Defender

[🔗 Portal](https://security.microsoft.com/)

### XDR

- Enable unified SIEM and XDR.

![](/_emdash/api/media/file/01M8FCPHAHZ289AMFR1QZRW2G2.png)

### Email & collaboration

- Peset Security Configuration Policies
    - Enable Standard Protection Preset Policies.

![](/_emdash/api/media/file/01M8FCPJVQQCRT77JFH005W5EQ.png)

![](/_emdash/api/media/file/01M8FCPMEPY9SS6647PR0B9Z4A.png)

![](/_emdash/api/media/file/01M8FCPNZHBW5M7ME2Q9E5DWBA.png)

### MDCA

- System
    - IP Address Ranges
        - If you have IP Ranges as Trusted Named Locations in EntraID, add them as Custom IP Address Ranges in MDCA with the category of Corporate

![](/_emdash/api/media/file/01M8FCPRZR37ACDK3452JR86S7.png)

- Cloud Discovery
    - Defender for Endpoint
        - Enforce App Access: `On`
    - User Enrichment
        - Enrich discovered identities: `On`
- Information Protection
    - Microsoft Information Protection
        - Enable automatically scan new files
        - Enable scanning protected files. You'll need to go through the OAUTH grant process.

![](/_emdash/api/media/file/01M8FCPTGX6QWAGGQ2ZSEHF8PX.png)

- Files
    - File monitoring
- Connected Apps
- App Connectors
    - Click Connect an app, choose Microsoft 365 from the list. Select all options.

![](/_emdash/api/media/file/01M8FCPW2Q12JERWN4CK2A3K3Z.png)

- Conditional access app control
    - Edge for Business protection: `On`
- App governance
    - Service Status: `On`

### Defender for Endpoint

Enable the following Advanced Features:

- Enable EDR in block mode: `On`
- Allow or block file: `On`
- Hide potential duplicate device records: `On`
- Custom network indicators: `On`
- Tamper protection: `On`
- Show user details: `On`
- Skype for business integration: `On`
- Microsoft Defender for Cloud Apps: `On`
- Web content filtering: `On`
- Device discovery: `On`
- Default to streamlined connectivity when onboarding devices in Defender portal​​: `On`
- Apply streamlined connectivity settings to devices managed by Intune and Defender for Cloud: `On`
- Live Response: `On`
- Live Response for Servers: `On`
- Share endpoint alerts with Microsoft Compliance Center: `On`
- Microsoft Intune connection: `On`
- Authenticated telemetry: `On`
- Preview features: `On`

### Defender for Identity

- Activation (MDE based agent)
    - Select the servers with MDE deployed and click Activate

![](/_emdash/api/media/file/01M8FCPXNSBF5AH7X69FNBZRBQ.png)

- Sensors
    - Click +Add Sensor, and download the installer and copy the Access key

![](/_emdash/api/media/file/01M8FCPZ81TJQBKNHH8T7FQ9Q0.png)

- Install the sensor on all DCs in AD. Use the access key when prompted by the installer.

![](/_emdash/api/media/file/01M8FCQ0T6XY4HW5S4R1R4JVPD.png)

- Active Directory
    - [Configure Event Collection via GPO](https://learn.microsoft.com/en-us/defender-for-identity/configure-windows-event-collection)
    - Configure Group Managed Service Account account
        - On the first DC
            - Create root KDS key

```powershell
Add-KdsRootKey -EffectiveTime ((get-date).addhours(-10))
```

- Purge kerberos tickets

```powershell
klist purge -li 0x3e7
```

- Create the gMSA

```powershell
New-ADServiceAccount accountname -PrincipalsAllowedToRetrieveManagedPassword "Domain Controllers" -DNSHostName accountname.domain.contoso.com
```

- Install the gMSA on the DC

```powershell
Install-ADServiceAccount -Identity 'accountname'
```

- On the other DCs, purge kerberos tickets and install the service account
    - Add the gMSA in the portal

![Adding a gMSA account](/_emdash/api/media/file/01M8FCQ2CJNB1QYR3BNKGT2T0T.png)

## Purview

### Audit

[🔗 Portal](https://purview.microsoft.com/audit/auditsearch)

- Enable Auditing
    - With the [ExchangeOnlineManagement module](https://www.powershellgallery.com/packages/ExchangeOnlineManagement) in PS5/PS7+

```powershell
Enable-OrganizationCustomization
Set-AdminAuditLogConfig -UnifiedAuditLogIngestionEnabled $true
```

- Make certain MailItemsAccessed is recorded.

### Device Onboarding

[🔗 Portal](https://compliance.microsoft.com/compliancesettings/deviceonboarding)  [📖 Windows](https://learn.microsoft.com/en-us/purview/device-onboarding-overview)  [📖 Mac](https://learn.microsoft.com/en-us/purview/device-onboarding-macos-overview)

- Enable Windows and Mac device onboarding. This requires MDE.

### Information Protection

#### Enable labeling for Protected content & PDFs

[📖 Enable Sensitivity Labels for Protected Content](https://learn.microsoft.com/en-us/purview/sensitivity-labels-sharepoint-onedrive-files#use-the-microsoft-purview-compliance-portal-to-enable-support-for-sensitivity-labels)

[📖 Enable labeling support for PDFs](https://learn.microsoft.com/en-us/purview/sensitivity-labels-sharepoint-onedrive-files#adding-support-for-pdf)

- Enable labeling for Protected content & PDFs
    - Using the [SharePoint Module](https://www.powershellgallery.com/packages/Microsoft.Online.SharePoint.PowerShell) in PowerShell 5

```powershell
connect-sposervice -url 'https://<tenant>-admin.sharepoint.com/'
Set-SPOTenant -EnableAIPIntegration $true
Set-SPOTenant -EnableSensitivityLabelforPDF $true
```

#### Enable Labeling for Containers

In a fresh tenant, there will not be any EntraID group settings configured, so those [need to be created](https://learn.microsoft.com/en-us/entra/identity/users/groups-settings-cmdlets). Then [enable labeling](https://learn.microsoft.com/en-us/entra/identity/users/groups-assign-sensitivity-labels?tabs=microsoft) for containers.  After that, you can [enable the label sync](https://learn.microsoft.com/en-us/purview/sensitivity-labels-teams-groups-sites#how-to-enable-sensitivity-labels-for-containers-and-synchronize-labels).

- With the Graph SDK in PS7+

```powershell
Connect-MgGraph -Scopes "Directory.ReadWrite.All"
$TemplateId = (Get-MgBetaDirectorySettingTemplate | where { $_.DisplayName -eq "Group.Unified" }).Id
$params = @{
   templateId = "$TemplateId"
   values = @(
      @{
         name = "EnableMIPLabels"
         value = "True"
      }
   )
}
New-MgBetaDirectorySetting -BodyParameter $params
```

- With the [ExchangeOnlineManagement module](https://www.powershellgallery.com/packages/ExchangeOnlineManagement) in PS5/PS7+

```powershell
Connect-IPPSSession
Execute-AzureAdLabelSync
```

#### Enable co-authoring for Encrypted Files

This can be [done in the portal](https://learn.microsoft.com/en-us/purview/sensitivity-labels-coauthoring#how-to-enable-co-authoring-for-files-with-sensitivity-labels), or via PowerShell.

- With the [ExchangeOnlineManagement module](https://www.powershellgallery.com/packages/ExchangeOnlineManagement) in PS5/PS7+

```powershell
Connect-IPPSSession
Set-PolicyConfig -EnableLabelCoauth:$true
```

#### Implement Secure by Default Labeling

Rationale and planning guidance are [here](https://learn.microsoft.com/en-us/purview/deploymentmodels/depmod-securebydefault-intro) . I've changed some of the configurations to more closely match what I've seen done with customers.

##### Label Definitions

**Personal**

Name & Display Name: `Personal`

Description for users: `Non-business data, for personal use only`

Scope: `Files & other data assets, Emails, Meetings`

Control access: `No`

Content marking: `No`

Auto-labeling: `Off`

**Public**

Name & Display Name: `Public`

Description for users: `Organization data that's specifically prepared and approved for public consumption.`

Scope: `Files & other data assets, Emails, Meetings`

Control access: `No`

Content marking: `No`

Auto-labeling: `Off`

Groups & Sites Protection Settings:

- Privacy and User Access: `Public or Private (depending on needs)`
- External user access: `Off`

**General**

Name & Display Name: `General`

Description for users: `Business data that isn't intended for public consumption. However, this can be shared with external partners, as required.`

Scope: `Files & other data assets, Emails, Meetings`

Control access:

- Assign permissions: `Now`
- Access expiration: `Never`
- Offline access: `Always`
- Permissions:
    - Users and Groups: `All users and groups in your organization`
    - Permissions: `Editor (Co-Author)`

Content marking:

- Footer: `Classified as Confidental`

Auto-labeling: `Off`

Groups & Sites Protection Settings:

- Privacy and User Access: `Public or Private`
- External user access: `Off`

**Confidential\\All Employees**

Name: `Confidental - All Employees`

Display Name: `All Employees`

Description for users: `Sensitive business data that could cause damage to the business if shared with unauthorized people. Examples include contracts, security reports, forecast summaries, and sales account data.`

Scope: `Files & other data assets, Emails, Meetings, Groups & Sites`

Control access:

- Assign permissions: `Now`
- Access expiration: `Never`
- Offline access: `Always`
- Permissions:
    - Users and Groups: `All users and groups in your organization`
    - Permissions: `Editor (Co-Author)`

Content marking:

- Footer: `Classified as Confidential`

Auto-labeling: `Off`

Groups & Sites Protection Settings:

- Privacy and User Access: `Private`
- External user access: `Off`

**Confidential\\Specific People**

Name: `Confidential - Specific People`

Display Name: `Specific People`

Description for users: `Confidential data that can be shared with trusted people inside and outside your organization. These people can also reshare the data as needed.`

Scope: `Files & other data assets, Emails, Meetings`

Control access:

- Assign permissions: `Let users decide`
    - Outlook: `Encrypt Only`
    - Word, Excel, PowerPoint: `Prompt`

Content marking:

- Footer: `Classified as Confidential`

Auto-labeling: `Off`

**Confidential\\Internal exception**

Name: `Confidential - Internal exception`

Display Name: `Internal exception`

Description for users: `Confidential data that doesn’t need to (or cannot) be encrypted. Use this option with care and appropriate business justification.`

Scope: `Files & other data assets, Emails, Meetings`

Content marking:

- Footer: `Classified as Confidential`

Auto-labeling: `Off`

**Highly Confidential\\All Employees**

Name: `Highly Confidential - All Employees`

Display Name: `All Employees`

Description for users: `Sensitive business data that could cause damage to the business if shared with unauthorized people. Examples include contracts, security reports, forecast summaries, and sales account data.`

Scope: `Files & other data assets, Emails, Meetings, Groups & Sites`

Control access:

- Assign permissions: `Now`
- Access expiration: `Never`
- Offline access: `Always`
- Permissions:
    - Users and Groups: `All users and groups in your organization`
    - Permissions: `Editor (Co-Author)`

Content marking:

- Footer: `Classified as Highly Confidential`

Auto-labeling:

- Content Contains: `All Credential Types`
- Instance Count: `1 to many`
- Confidence: `High`

Groups & Sites Protection Settings:

- Privacy and User Access: `Private`
- External user access: `Off`

**Highly Confidential\\Specific People**

Name: `Highly Confidential - Specific People`

Display Name: `Specific People`

Description for users: `Highly confidential data that requires protection and can be viewed only by people you specify and with the permission level you choose.`

Scope: `Files & other data assets, Emails, Meetings`

Control access:

- Assign permissions: `Let users decide`
    - Outlook: `Encrypt Only`
    - Word, Excel, PowerPoint: `Prompt`

Content marking:

- Footer: `Classified as Highly Confidential`

Auto-labeling: `Off`

**Highly Confidential\\Internal exception**

Name: `Highly Confidential - Internal exception`

Display Name: `Internal exception`

Description for users: `Highly Confidential data that doesn’t need to (or cannot) be encrypted. Use this option with care and appropriate business justification.`

Scope: `Files & other data assets, Emails, Meetings`

Content marking:

- Footer: `Classified as Confidential`

Auto-labeling: `Off`

##### Label Publishing Policies

Deploy the above labels to users

Default Labels:

- Documents: `Confidential/All Employees`
- Emails: `General`
    - Inherit label from attachments: `Automatically apply`

##### Additional Controls

- Consider setting SharePoint files to be [sensitive by default](https://learn.microsoft.com/en-us/sharepoint/sensitive-by-default). Guest access to newly added content is restricted until it undergoes a sensitive content scan and applicable DLP policies with content-based conditions are enforced.
- Use labels to [set the default sharing link](https://learn.microsoft.com/en-us/purview/sensitivity-labels-default-sharing-link) for SharePoint sites to `People in your organization`.

### DLP

#### Settings

[🔗 Portal](https://compliance.microsoft.com/datalossprevention)

##### Endpoint DLP

[📘 Docs](https://learn.microsoft.com/en-us/purview/dlp-configure-endpoint-settings)

- Advanced classification scanning and protection: `On`
- Advanced label-based protection for all files on devices `On`
- Setup Evidence collection for file activities on devices: `On`
    - Storage type: `Microsoft managed`
- Browser and domain restrictions to sensitive data
    - Full URL for 'File copied to cloud: `On`

##### Analytics

- Activate analytics: `On`

##### Just in time protection

[📘 Docs](https://learn.microsoft.com/en-us/purview/endpoint-dlp-learn-about#just-in-time-protection)

- Locations to monitor: `Devices`
- Fallback action: `Block`

### MIP Scanner

[🔗 Portal](https://compliance.microsoft.com/compliancesettings/scanner_onboarding)

[📘 Docs](https://learn.microsoft.com/en-us/purview/deploy-scanner)

Prerequisite

- Service account in AD, exclude from MFA registration and CAs
- SQL server for the scanner, as well as a windows server.

Deployment

- Create a Scanner Cluster

![](/_emdash/api/media/file/01M8FCQ3YY21FSPVWH4TFQVGVK.png)

- Create a Content Scan Job. Be sure to disable any of the auto options - this will just be for scanning.

![](/_emdash/api/media/file/01M8FCECPE2WRGK6QZ7SY5B9ZP.png)

#### Exact Data Match

[🔗 Portal](https://compliance.microsoft.com/insiderriskmgmt?viewid=policies)  [📘 Docs](https://learn.microsoft.com/en-us/purview/insider-risk-management-policies)

##### EDM SIT

- Create a new EDM SIT. Since I work in healthcare, I typically use [Synthea](https://github.com/synthetichealth/synthea) to generate patient records. We do have [sample industry files](https://learn.microsoft.com/en-us/purview/sit-get-started-exact-data-match-export-data#sample-file-templates) you can use.
- Make note of the datastore name when you finish the EDM wizard. You'll need it for the EDM uploader.

##### EDM Uploader Tool

1. Create a service account for the EDM upload agents to run as.
1. Create a EntraID security group named `EDM_DataUploaders` and add the service account to it.
1. Install the EDM upload tool to `c:\EDM`
1. Place sample data in `c:\EDM\Data`
1. Save the schema `.\EdmUploadAgent.exe /SaveSchema /DataStoreName your_data_store_name /OutputDir c:\edm\data`
1. Create `c:\EDM\hash`
1. Upload the data `.\EdmUploadAgent.exe /uploaddata /datastorename your_data_store_name /datafile C:\edm\data\your_data.csv /hashlocation c:\edm\hash /schema C:\edm\data\your_data_store_name.xml /allowedbadlinespercentage 5`

### Insider Risk Management

> **Warning: Work in Progress —** This section is not complete.

#### Roles

[🔗 Portal](https://compliance.microsoft.com/compliancecenterpermissions)  [📘 Docs](https://learn.microsoft.com/en-us/purview/insider-risk-management-configure#step-1-required-enable-permissions-for-insider-risk-management)

- Add your account to the `Insider Risk Management` role.
- Create a role group called `Data Connector Admins`, add the `Data Connector Admin` role to it and add your account to the role group.

#### Browser Activity Plugins

- Deploy the Edge profile via Intune as described [here](https://learn.microsoft.com/en-us/purview/insider-risk-management-browser-support#option-2-intune-setup-for-edge)
- Deploy the Chrome profile via Intune as described [here](https://learn.microsoft.com/en-us/purview/insider-risk-management-browser-support#option-2-intune-setup-for-chrome)

#### Settings

[🔗 Portal](https://purview.microsoft.com/settings/application-settings/insiderriskmgmt)  [📘 Docs](https://learn.microsoft.com/en-us/purview/insider-risk-management-settings)

- Analytics
    - Insights at tenant & user level: `On`
- Data sharing
    - Share user risk details with other security solutions: `On`
- Policy indicators
    - Select all indicators under the following categories
        - Office
        - Device
        - Microsoft Defender for Cloud Apps
        - Cumulative exfiltration detection
        - Risk score boosters
        - Generative AI Apps
            - Microsoft Copilot Experiences
        - Microsoft Entra
            - Risk Detection indicators

##### Analytics

- Toggle analytics on

##### Policy Indicators

- Select all indicators under the following categories
    - Office
    - Device
    - Microsoft Defender for Endpoint
    - Risky Browsing
    - Microsoft Defender for Cloud Apps

#### Adaptive Protection

🔗[Portal](https://purview.microsoft.com/insiderriskmgmt/dynamicriskprevention)

**1.** Turn on adaptive protection with the quick setup option

![](/_emdash/api/media/file/01M8FCQ5GHKMKX5SYKYF2YBR12.png)

**2.** Wait for that to process. Once complete, go back and enable Adaptive Protection under Adaptive Protection settings

![](/_emdash/api/media/file/01M8FCQ72G7CS26G6QYCBTBRFP.png)

#### Polices

[🔗 Portal](https://compliance.microsoft.com/insiderriskmgmt?viewid=policies)  [📘 Docs](https://learn.microsoft.com/en-us/purview/insider-risk-management-policies)

**1.** Create a Data Leaks policy from the template

![](/_emdash/api/media/file/01M8FCQ8P46WEH7PSZS344EQT4.png)

**2.** Target all users

**3.** Choose not to prioritize content.

![](/_emdash/api/media/file/01M8FCQA82Z31CS3S9NMXCRPD3.png)

**4.** For triggering events, choose `User performs an exfiltration activity`

**5.** For thresholds, choose `Apply built-in thresholds.`

**6.** For indicators, leave the default ones checked.

### DSPM for AI

🔗[Portal](https://purview.microsoft.com/purviewforai/unifiedoverview) 📘[Docs](https://learn.microsoft.com/en-us/purview/ai-microsoft-purview)

Under Get started in the portal, click on **Extend your insights for data discovery**, then create the two policies from the flyout.

- DSPM for AI - Detect when users visit AI sites
- DSPM for AI - Detect sensitive info added to AI sites

Under Recommendations, create the sample policies from all recommendation actions that include policies.

### Communication Compliance

🔗[Portal](https://purview.microsoft.com/settings/application-settings/cc)

- Grant Teams meeting recording access.

### eDiscovery

- Create a Role Group named EDiscovery Administrators, assign it the

## SharePoint

- Enable the [SharePoint Entra B2B Integration](https://learn.microsoft.com/en-us/sharepoint/sharepoint-azureb2b-integration)

In Windows PowerShell 5

```powershell
connect-sposervice -url '<tenant>.-admin.sharepoint.com'
Set-SPOTenant -EnableAzureADB2BIntegration $true
```

- Change Sharing settings from the insecure defaults
    - Move the external sharing sliders to Content can be shared with: `New and existing guests`
    - Uncheck `Allow guests to share items they don't own`
- Change File and folder default links to: `Only people in your organization`

![](/_emdash/api/media/file/01M8FCQBTQCQFPED6Z9H3Z3HJN.png)
