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
          // Save the raw JSON results as a file
          let blob = new Blob([JSON.stringify(apiResults, null, 2)], { type: "application/json" });
          a.href = URL.createObjectURL(blob);
          a.addEventListener("click", (e) => {
            setTimeout(() => URL.revokeObjectURL(e.target.href), 30 * 1000);
          });
          a.click();
          a.parentNode.removeChild(a);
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
