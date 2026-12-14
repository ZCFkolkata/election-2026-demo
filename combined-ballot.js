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
const voterInfo = JSON.parse(
    sessionStorage.getItem("voter_info") || "null"
);

if (!token || !voterInfo) {
    window.location.replace("index.html");
    throw new Error("No active voter session.");
}


// Get dropdown ID
function getDropdownId(election, position) {
    return `${election.prefix}-${position}`;
}


// Load candidates
async function loadCandidates(election) {

    const reviewButton = document.getElementById(
        `${election.prefix}-review`
    );

    reviewButton.disabled = true;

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

        reviewButton.disabled = false;

    } catch (error) {

        console.error("Candidate loading error:", error);

        document.getElementById(
            `${election.prefix}-status`
        ).textContent = "Unable to load candidates. Please refresh.";

    }

}


// Prevent duplicate selections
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


// Review ballot
function reviewBallot(election) {

    for (const position of election.positions) {

        const dropdown = document.getElementById(
            getDropdownId(election, position)
        );

        if (!dropdown.value) {

            alert("Please complete every position.");

            dropdown.focus();

            return;

        }

    }

    const reviewDetails = document.getElementById(
        `${election.prefix}-review-details`
    );

    reviewDetails.innerHTML = "";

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

    document.getElementById(
        `${election.prefix}-review-section`
    ).style.display = "block";

    document.getElementById(
        `${election.prefix}-review-section`
    ).scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

}


// Edit selections
function editBallot(election) {

    document.getElementById(
        `${election.prefix}-review-section`
    ).style.display = "none";

}


// Submit ballot
async function submitBallot(election) {

    const submitButton = document.getElementById(
        `${election.prefix}-submit`
    );

    const selections = {};

    for (const position of election.positions) {

        const dropdown = document.getElementById(
            getDropdownId(election, position)
        );

        if (!dropdown.value) {
            alert("Please complete every position.");
            return;
        }

        selections[position] = dropdown.value;

    }

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {

        const response = await fetch(API_URL, {

            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "apikey": SUPABASE_PUBLISHABLE_KEY
            },

            body: JSON.stringify({
                token: token,
                election_category: election.category,
                selections: selections
            })

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Submission failed."
            );
        }

        alert(result.message);

        // Lock the submitted election
        election.positions.forEach(position => {

            document.getElementById(
                getDropdownId(election, position)
            ).disabled = true;

        });

        document.getElementById(
            `${election.prefix}-review`
        ).disabled = true;

        document.getElementById(
            `${election.prefix}-edit`
        ).disabled = true;

        document.getElementById(
            `${election.prefix}-review-section`
        ).style.display = "none";

        submitButton.textContent = "Submitted";

        // Update saved voter status
        voterInfo[
            election.category === "executive"
                ? "executive_submitted"
                : "womens_submitted"
        ] = true;

        sessionStorage.setItem(
            "voter_info",
            JSON.stringify(voterInfo)
        );

        updateElectionStatus(election);

        document.getElementById(
            "submission-message"
        ).textContent = "Your ballot has been recorded successfully.";

    } catch (error) {

        console.error("Submission error:", error);

        alert(error.message);

        submitButton.disabled = false;
        submitButton.textContent = "Confirm & Submit";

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

        status.textContent = "You are not eligible for this election.";

        form.style.display = "none";

    } else if (submitted) {

        status.textContent = "✓ Your ballot has already been submitted.";

        form.style.display = "none";

    } else {

        status.textContent = "You are eligible to vote in this election.";

    }

}


// Set up event listeners
Object.values(elections).forEach(election => {

    document.getElementById(
        `${election.prefix}-review`
    ).addEventListener("click", () => {
        reviewBallot(election);
    });

    document.getElementById(
        `${election.prefix}-edit`
    ).addEventListener("click", () => {
        editBallot(election);
    });

    document.getElementById(
        `${election.prefix}-submit`
    ).addEventListener("click", () => {
        submitBallot(election);
    });

});


// Initialize page
async function initializeBallots() {

    for (const election of Object.values(elections)) {

        updateElectionStatus(election);

        const eligible = election.category === "executive"
            ? voterInfo.executive_eligible
            : voterInfo.womens_eligible;

        const submitted = election.category === "executive"
            ? voterInfo.executive_submitted
            : voterInfo.womens_submitted;

        if (eligible && !submitted) {
            await loadCandidates(election);
        }

    }

}

initializeBallots();
