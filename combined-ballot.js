// Combined Election Ballot

const API_URL =
    "https://bhorswdcqproyhbnfwit.supabase.co/functions/v1/submit-ballot";

const elections = {
    executive: {
        category: "executive",
        prefix: "exec",
        positions: [
            "chairman",
            "vice-chairman",
            "secretary",
            "assistant-secretary",
            "finance-secretary",
            "assistant-finance",
            "mission-secretary",
            "assistant-mission"
        ]
    },

    womens: {
        category: "womens",
        prefix: "women",
        positions: [
            "chairperson",
            "vice-chairperson",
            "secretary",
            "assistant-secretary",
            "finance-secretary",
            "assistant-finance"
        ]
    }
};


// Check voter session
const token = sessionStorage.getItem("voter_session");

let voterInfo;

try {
    voterInfo = JSON.parse(
        sessionStorage.getItem("voter_info") || "null"
    );
} catch {
    voterInfo = null;
}

if (!token || !voterInfo) {
    window.location.replace("index.html");
    throw new Error("No active voter session.");
}


const reviewButton = document.getElementById("combined-review");
const reviewSection = document.getElementById("combined-review-section");
const reviewDetails = document.getElementById("combined-review-details");
const editButton = document.getElementById("combined-edit");
const submitButton = document.getElementById("combined-submit");
const submissionMessage = document.getElementById("submission-message");


// Get dropdown ID
function getDropdownId(election, position) {
    return `${election.prefix}-${position}`;
}


// Determine which elections are still pending
function getPendingElections() {
    return Object.values(elections).filter(election => {

        const eligible = election.category === "executive"
            ? voterInfo.executive_eligible
            : voterInfo.womens_eligible;

        const submitted = election.category === "executive"
            ? voterInfo.executive_submitted
            : voterInfo.womens_submitted;

        return eligible === true && submitted !== true;
    });
}


// Load candidates
async function loadCandidates(election) {

    try {

        const { data, error } = await supabaseClient
            .from("demo_candidates")
            .select("candidate_name")
            .eq("election_category", election.category)
            .eq("is_active", true)
            .order("candidate_name", { ascending: true });

        if (error) throw error;

        if (!data || data.length === 0) {
            throw new Error("No candidates available.");
        }

        election.positions.forEach(position => {

            const dropdown = document.getElementById(
                getDropdownId(election, position)
            );

            data.forEach(candidate => {

                const option = document.createElement("option");

                option.value = candidate.candidate_name;
                option.textContent = candidate.candidate_name;

                dropdown.appendChild(option);

            });

            dropdown.addEventListener("change", () => {
                updateDropdowns(election);
            });

        });

        return true;

    } catch (error) {

        console.error("Candidate loading error:", error);

        document.getElementById(
            `${election.prefix}-status`
        ).textContent = "Unable to load candidates. Please refresh.";

        return false;
    }
}


// Prevent duplicate candidate selections
function updateDropdowns(election) {

    const selectedCandidates = election.positions.map(position =>
        document.getElementById(
            getDropdownId(election, position)
        ).value
    );

    election.positions.forEach(position => {

        const dropdown = document.getElementById(
            getDropdownId(election, position)
        );

        Array.from(dropdown.options).forEach(option => {

            if (option.value === "") return;

            option.disabled =
                selectedCandidates.includes(option.value) &&
                dropdown.value !== option.value;

        });

    });

}


// Collect selections for one election
function collectSelections(election) {

    const selections = {};

    for (const position of election.positions) {

        const dropdown = document.getElementById(
            getDropdownId(election, position)
        );

        if (!dropdown.value) {
            alert("Please complete every position.");

            dropdown.focus();

            return null;
        }

        selections[position] = dropdown.value;
    }

    return selections;
}


// Review all pending elections together
function reviewBallot() {

    const pendingElections = getPendingElections();

    if (pendingElections.length === 0) {
        alert("There are no pending elections to submit.");
        return;
    }

    reviewDetails.replaceChildren();

    for (const election of pendingElections) {

        const selections = collectSelections(election);

        if (!selections) return;

        const heading = document.createElement("h3");

        heading.textContent =
            election.category === "executive"
                ? "Executive Committee"
                : "Women's Wing";

        reviewDetails.appendChild(heading);

        election.positions.forEach(position => {

            const dropdown = document.getElementById(
                getDropdownId(election, position)
            );

            const label = document.querySelector(
                `label[for="${getDropdownId(election, position)}"]`
            );

            const item = document.createElement("p");

            item.textContent =
                label.textContent + ": " + dropdown.value;

            reviewDetails.appendChild(item);

        });

    }

    reviewSection.style.display = "block";
    reviewButton.style.display = "none";

    reviewSection.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

}


// Return to editing
function editBallot() {

    reviewSection.style.display = "none";
    reviewButton.style.display = "inline-block";

    reviewButton.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

}


// Submit all pending elections in one request
async function submitBallot() {

    const pendingElections = getPendingElections();

    if (pendingElections.length === 0) {
        alert("There are no pending elections to submit.");
        return;
    }

    const executiveSelections = pendingElections.some(
        election => election.category === "executive"
    )
        ? collectSelections(elections.executive)
        : null;

    if (
        pendingElections.some(
            election => election.category === "executive"
        ) && !executiveSelections
    ) {
        return;
    }

    const womensSelections = pendingElections.some(
        election => election.category === "womens"
    )
        ? collectSelections(elections.womens)
        : null;

    if (
        pendingElections.some(
            election => election.category === "womens"
        ) && !womensSelections
    ) {
        return;
    }

    submitButton.disabled = true;
    editButton.disabled = true;
    submitButton.textContent = "Submitting...";

    reviewButton.disabled = true;

    try {

        const response = await fetch(API_URL, {

            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "apikey": SUPABASE_PUBLISHABLE_KEY
            },

            body: JSON.stringify({
                token: token,
                executive_selections: executiveSelections,
                womens_selections: womensSelections
            })

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Submission failed."
            );
        }

        // Update local voter status only after backend success
        pendingElections.forEach(election => {

            if (election.category === "executive") {
                voterInfo.executive_submitted = true;
            }

            if (election.category === "womens") {
                voterInfo.womens_submitted = true;
            }

            election.positions.forEach(position => {

                document.getElementById(
                    getDropdownId(election, position)
                ).disabled = true;

            });

        });

        sessionStorage.setItem(
            "voter_info",
            JSON.stringify(voterInfo)
        );

        pendingElections.forEach(updateElectionStatus);

        reviewSection.style.display = "none";
        reviewButton.style.display = "none";

        submissionMessage.textContent =
            "✓ Your ballot has been recorded successfully.";

        submissionMessage.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        submitButton.textContent = "Submitted";

    } catch (error) {

        console.error("Submission error:", error);

        alert(error.message);

        submitButton.disabled = false;
        editButton.disabled = false;
        submitButton.textContent = "Confirm & Submit";

        reviewButton.disabled = false;

    }

}


// Display election status
function updateElectionStatus(election) {

    const status = document.getElementById(
        `${election.prefix}-status`
    );

    const form = document.getElementById(
        `${election.prefix}-form`
    );

    const eligible = election.category === "executive"
        ? voterInfo.executive_eligible
        : voterInfo.womens_eligible;

    const submitted = election.category === "executive"
        ? voterInfo.executive_submitted
        : voterInfo.womens_submitted;

    if (!eligible) {

        status.textContent =
            "You are not eligible for this election.";

        form.style.display = "none";

    } else if (submitted) {

        status.textContent =
            "✓ Your ballot has already been submitted.";

        form.style.display = "none";

    } else {

        status.textContent =
            "You are eligible to vote in this election.";

    }

}


// Event listeners
reviewButton.addEventListener("click", reviewBallot);

editButton.addEventListener("click", editBallot);

submitButton.addEventListener("click", submitBallot);


// Initialize page
async function initializeBallots() {

    const pendingElections = getPendingElections();

    Object.values(elections).forEach(updateElectionStatus);

    if (pendingElections.length === 0) {

        reviewButton.style.display = "none";

        submissionMessage.textContent =
            "You have completed all elections for which you are eligible.";

        return;
    }

    reviewButton.disabled = true;

    const results = await Promise.all(
        pendingElections.map(loadCandidates)
    );

    if (results.every(success => success)) {

        reviewButton.disabled = false;

    } else {

        reviewButton.disabled = true;

    }

}


initializeBallots();
