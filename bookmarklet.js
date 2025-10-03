// == Finary Export Bookmarklet ==
// This script fetches your Finary organizations, accounts, and all transactions for each account,
// then saves the raw API responses as a single JSON file for backup or analysis.
(function () {
  /**
   * Entry point for the bookmarklet
   */
  function main() {
    log("Hello", "bookmarklet!");
    exportFinaryData();
  }

  /**
   * Simple logger with a 'Bookmarklet:' prefix
   */
  function log() {
    if ("console" in window && "log" in console) {
      log = function () {
        var args = Array.prototype.slice.apply(arguments);
        args.unshift("Bookmarklet:");
        console.log.apply(console, args);
      };
    }
  }

  /**
   * Main export logic: fetches organizations, accounts, and all transactions, then saves as JSON
   */
  function exportFinaryData() {
    const rootUrl = "https://api.finary.com";

    // Prepare a download link for the JSON file
    const a = document.createElement("a");
    const date = new Date().toISOString().replaceAll(/-|:|Z/g, "").replace("T", "_").substr(0, 15);
    a.download = `finary_${date}.json`;
    document.body.appendChild(a);

    // This object will hold all API responses
    const apiResults = {};

    // Step 1: Get authentication token from Clerk
    window.Clerk.session.getToken().then(function (token) {
      // Step 2: Fetch organizations
      fetchOrganizations(token, function (orgResponse) {
        apiResults.organizations = orgResponse;
        const orgId = orgResponse.result[0].id;

        // Step 3: Fetch accounts for the first organization
        fetchAccounts(token, orgId, function (accountsResponse) {
          apiResults.holdings_accounts = accountsResponse;
          const accounts = accountsResponse.result || [];

          // Step 4: Find membershipId (required for transactions API)
          let membershipId =
            (orgResponse.result[0].memberships &&
              orgResponse.result[0].memberships[0] &&
              orgResponse.result[0].memberships[0].id) ||
            (accounts[0] && accounts[0].membership_id) ||
            null;

          // Step 5: Fetch all transactions for all accounts
          fetchAllAccountsTransactions(token, orgId, membershipId, accounts, function (transactionsResults) {
            apiResults.transactions = transactionsResults;
            saveJsonFile(apiResults, a);
          });
        });
      });
    });
  }

  /**
   * Fetch organizations for the current user
   * @param {string} token - Auth token
   * @param {function} cb - Callback with organizations response
   */
  function fetchOrganizations(token, cb) {
    const url = "https://api.finary.com/users/me/organizations";
    const req = new XMLHttpRequest();
    req.withCredentials = true;
    req.addEventListener("load", function () {
      cb(JSON.parse(this.responseText));
    });
    req.open("GET", url);
    req.setRequestHeader("x-finary-client-id", "webapp");
    req.setRequestHeader("accept", "application/json, text/plain, */*");
    req.setRequestHeader("authorization", "Bearer " + token);
    req.send();
  }

  /**
   * Fetch all holdings accounts for an organization
   * @param {string} token - Auth token
   * @param {string} orgId - Organization ID
   * @param {function} cb - Callback with accounts response
   */
  function fetchAccounts(token, orgId, cb) {
    const url = `https://api.finary.com/organizations/${orgId}/holdings_accounts`;
    const req = new XMLHttpRequest();
    req.withCredentials = true;
    req.addEventListener("load", function () {
      cb(JSON.parse(this.responseText));
    });
    req.open("GET", url);
    req.setRequestHeader("x-finary-client-id", "webapp");
    req.setRequestHeader("accept", "application/json, text/plain, */*");
    req.setRequestHeader("authorization", "Bearer " + token);
    req.send();
  }

  /**
   * Fetch all transactions for all accounts, paginating as needed
   * @param {string} token - Auth token
   * @param {string} orgId - Organization ID
   * @param {string} membershipId - Membership ID
   * @param {Array} accounts - List of account objects
   * @param {function} cb - Callback with all transactions {accountId: [txs]}
   */
  function fetchAllAccountsTransactions(token, orgId, membershipId, accounts, cb) {
    const transactionsResults = {};
    if (!accounts.length) {
      cb(transactionsResults);
      return;
    }
    let completed = 0;
    accounts.forEach(function (account) {
      fetchAllTransactionsForAccount(token, orgId, membershipId, account.id, function (allTxs) {
        transactionsResults[account.id] = allTxs;
        completed++;
        if (completed === accounts.length) {
          cb(transactionsResults);
        }
      });
    });
  }

  /**
   * Fetch all transactions for a single account, paginating until all are fetched
   * @param {string} token - Auth token
   * @param {string} orgId - Organization ID
   * @param {string} membershipId - Membership ID
   * @param {string} accountId - Account ID
   * @param {function} cb - Callback with all transactions array
   */
  function fetchAllTransactionsForAccount(token, orgId, membershipId, accountId, cb) {
    let allTxs = [];
    let page = 1;
    const per_page = 100;
    function fetchPage() {
      const url = `https://api.finary.com/organizations/${orgId}/memberships/${membershipId}/portfolio/investments/accounts/${accountId}/transactions?page=${page}&per_page=${per_page}&account_id=${accountId}`;
      const reqTx = new XMLHttpRequest();
      reqTx.withCredentials = true;
      reqTx.addEventListener("load", function () {
        const txResp = JSON.parse(this.responseText);
        const txs = txResp.result || [];
        allTxs = allTxs.concat(txs);
        if (txs.length === per_page) {
          page++;
          fetchPage();
        } else {
          cb(allTxs);
        }
      });
      reqTx.open("GET", url);
      reqTx.setRequestHeader("x-finary-client-id", "webapp");
      reqTx.setRequestHeader("accept", "application/json, text/plain, */*");
      reqTx.setRequestHeader("authorization", "Bearer " + token);
      reqTx.send();
    }
    fetchPage();
  }

  /**
   * Save the collected API results as a JSON file
   * @param {object} apiResults - The data to save
   * @param {HTMLElement} a - The anchor element to trigger download
   */
  function saveJsonFile(apiResults, a) {
    const blob = new Blob([JSON.stringify(apiResults, null, 2)], { type: "application/json" });
    a.href = URL.createObjectURL(blob);
    a.addEventListener("click", (e) => {
      setTimeout(() => URL.revokeObjectURL(e.target.href), 30 * 1000);
    });
    a.click();
    a.parentNode.removeChild(a);
  }

  // Start the bookmarklet
  main();
})();
