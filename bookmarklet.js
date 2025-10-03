(function () {
  function main() {
    log("Hello", "bookmarklet!");

    exportCSV();
  }

  function log() {
    if ("console" in window && "log" in console) {
      log = function () {
        var args = Array.prototype.slice.apply(arguments);
        args.unshift("Bookmarklet:");
        console.log.apply(console, args);
      };
    }
  }

  function exportCSV() {
    const rootUrl = "https://api.finary.com";

    var a = document.createElement("a");
    var date = new Date().toISOString().replaceAll(/-|:|Z/g, "").replace("T", "_").substr(0, 15);
    a.download = `finary_${date}.json`;
    document.body.appendChild(a);

    // This will hold the raw JSON API responses
    let apiResults = {};

    window.Clerk.session.getToken().then(function (value) {
      let token = value;
      let organisationUrl = `${rootUrl}/users/me/organizations`;
      const req = new XMLHttpRequest();
      req.withCredentials = true;
      req.addEventListener("load", function () {
        let orgResponse = JSON.parse(this.responseText);
        apiResults.organizations = orgResponse;
        let organisationId = orgResponse["result"][0]["id"];
        const accountsUrl = `${rootUrl}/organizations/${organisationId}/holdings_accounts`;
        const reqAccounts = new XMLHttpRequest();
        reqAccounts.withCredentials = true;
        reqAccounts.addEventListener("load", function () {
          let accountsResponse = JSON.parse(this.responseText);
          apiResults.holdings_accounts = accountsResponse;

          // Fetch all transactions for all accounts
          let accounts = accountsResponse.result || [];
          let transactionsResults = {};

          // Helper to fetch all pages of transactions for a single account
          function fetchAllTransactions(orgId, membershipId, accountId, cb) {
            let allTxs = [];
            let page = 1;
            let per_page = 100;
            function fetchPage() {
              let url = `${rootUrl}/organizations/${orgId}/memberships/${membershipId}/portfolio/investments/accounts/${accountId}/transactions?page=${page}&per_page=${per_page}&account_id=${accountId}`;
              const reqTx = new XMLHttpRequest();
              reqTx.withCredentials = true;
              reqTx.addEventListener("load", function () {
                let txResp = JSON.parse(this.responseText);
                let txs = txResp.result || [];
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

          // Find membershipId for the user (from organizations response)
          let orgId = apiResults.organizations.result[0].id;
          let membershipId =
            (apiResults.organizations.result[0].memberships &&
              apiResults.organizations.result[0].memberships[0] &&
              apiResults.organizations.result[0].memberships[0].id) ||
            null;

          if (!membershipId) {
            // fallback: try to find membershipId from holdings_accounts
            membershipId = accounts[0] && accounts[0].membership_id;
          }

          let accountsToFetch = accounts.length;
          if (accountsToFetch === 0) {
            // No accounts, just save
            let blob = new Blob([JSON.stringify(apiResults, null, 2)], { type: "application/json" });
            a.href = URL.createObjectURL(blob);
            a.addEventListener("click", (e) => {
              setTimeout(() => URL.revokeObjectURL(e.target.href), 30 * 1000);
            });
            a.click();
            a.parentNode.removeChild(a);
            return;
          }

          let completed = 0;
          accounts.forEach(function (account) {
            let accountId = account.id;
            fetchAllTransactions(orgId, membershipId, accountId, function (allTxs) {
              transactionsResults[accountId] = allTxs;
              completed++;
              if (completed === accountsToFetch) {
                // All done, add to apiResults and save
                apiResults.transactions = transactionsResults;
                let blob = new Blob([JSON.stringify(apiResults, null, 2)], { type: "application/json" });
                a.href = URL.createObjectURL(blob);
                a.addEventListener("click", (e) => {
                  setTimeout(() => URL.revokeObjectURL(e.target.href), 30 * 1000);
                });
                a.click();
                a.parentNode.removeChild(a);
              }
            });
          });
        });
        reqAccounts.open("GET", accountsUrl);
        reqAccounts.setRequestHeader("x-finary-client-id", "webapp");
        reqAccounts.setRequestHeader("accept", "application/json, text/plain, */*");
        reqAccounts.setRequestHeader("authorization", "Bearer " + token);
        reqAccounts.send();
      });
      req.open("GET", organisationUrl);
      req.setRequestHeader("x-finary-client-id", "webapp");
      req.setRequestHeader("accept", "application/json, text/plain, */*");
      req.setRequestHeader("authorization", "Bearer " + token);
      req.send();
    });
  }

  main();
})();
