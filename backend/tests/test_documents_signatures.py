"""Document upload validation/access; form generation + signature rules."""
import base64

from tests.conftest import make_enrollment, make_learner, make_learner_user

PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
SIGNATURE_DATA_URL = "data:image/png;base64," + base64.b64encode(PNG_BYTES).decode()


def upload(client, headers, learner_id, filename="id.pdf", data=PDF_BYTES,
           content_type="application/pdf", document_type="government_id"):
    return client.post(
        f"/api/v1/learners/{learner_id}/documents",
        files={"file": (filename, data, content_type)},
        data={"document_type": document_type},
        headers=headers,
    )


def test_document_upload_download_verify_delete(client, staff_headers):
    learner = make_learner(client, staff_headers)
    response = upload(client, staff_headers, learner["id"])
    assert response.status_code == 201, response.text
    document = response.json()
    assert document["verification_status"] == "uploaded"
    assert document["size_bytes"] == len(PDF_BYTES)
    assert "storage_key" not in document

    download = client.get(f"/api/v1/documents/{document['id']}/download",
                          headers=staff_headers)
    assert download.status_code == 200
    assert download.content == PDF_BYTES

    verified = client.patch(
        f"/api/v1/documents/{document['id']}",
        json={"verification_status": "verified", "review_notes": "Looks good"},
        headers=staff_headers,
    )
    assert verified.json()["verification_status"] == "verified"

    replaced = client.post(
        f"/api/v1/documents/{document['id']}/replace",
        files={"file": ("id2.png", PNG_BYTES, "image/png")},
        headers=staff_headers,
    )
    assert replaced.status_code == 200
    assert replaced.json()["verification_status"] == "uploaded"
    assert replaced.json()["content_type"] == "image/png"

    deleted = client.delete(f"/api/v1/documents/{document['id']}", headers=staff_headers)
    assert deleted.status_code == 204
    assert client.get(f"/api/v1/documents/{document['id']}/download",
                      headers=staff_headers).status_code == 404


def test_document_upload_validation(client, staff_headers):
    learner = make_learner(client, staff_headers)
    # Bad extension
    assert upload(client, staff_headers, learner["id"], "evil.exe",
                  b"MZ....", "application/octet-stream").status_code == 422
    # MIME mismatch
    assert upload(client, staff_headers, learner["id"], "id.pdf",
                  PDF_BYTES, "image/png").status_code == 422
    # Magic-byte mismatch (claims PDF, is not)
    assert upload(client, staff_headers, learner["id"], "id.pdf",
                  b"not a pdf at all", "application/pdf").status_code == 422
    # Oversize (>10 MB)
    big = b"%PDF-" + b"0" * (10 * 1024 * 1024)
    assert upload(client, staff_headers, learner["id"], "big.pdf",
                  big, "application/pdf").status_code == 422
    # Invalid document type
    assert upload(client, staff_headers, learner["id"],
                  document_type="passport").status_code == 422


def test_document_unauthorized_access(client, owner_headers, staff_headers,
                                      instructor_headers):
    own = make_learner(client, staff_headers, phone="9000000021", name="Doc Owner")
    other = make_learner(client, staff_headers, phone="9000000022", name="Doc Other")
    document = upload(client, staff_headers, own["id"]).json()

    own_headers = make_learner_user(client, owner_headers, own["id"],
                                    email="docowner@example.com")
    other_headers = make_learner_user(client, owner_headers, other["id"],
                                      email="docother@example.com")

    # Owning learner can list + download.
    assert client.get(f"/api/v1/learners/{own['id']}/documents",
                      headers=own_headers).status_code == 200
    assert client.get(f"/api/v1/documents/{document['id']}/download",
                      headers=own_headers).status_code == 200
    # Another learner cannot.
    assert client.get(f"/api/v1/learners/{own['id']}/documents",
                      headers=other_headers).status_code == 403
    assert client.get(f"/api/v1/documents/{document['id']}/download",
                      headers=other_headers).status_code == 403
    # Instructor cannot.
    assert client.get(f"/api/v1/documents/{document['id']}/download",
                      headers=instructor_headers).status_code == 403
    assert client.get("/api/v1/documents", headers=instructor_headers).status_code == 403


def test_form_generate_sign_and_double_sign_409(client, staff_headers, courses):
    learner = make_learner(client, staff_headers, date_of_birth="2000-01-01")
    enrollment = make_enrollment(client, staff_headers, learner["id"],
                                 courses["car-learner"]["id"], discount_paise=50000)

    # Signing before a form exists is a conflict.
    early = client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": True, "signer_name": "Asha Kumar"}, headers=staff_headers,
    )
    assert early.status_code == 409
    assert client.get(f"/api/v1/enrollments/{enrollment['id']}/form",
                      headers=staff_headers).status_code == 404

    generated = client.post(f"/api/v1/enrollments/{enrollment['id']}/form",
                            headers=staff_headers)
    assert generated.status_code == 201, generated.text
    form = generated.json()
    assert form["version"] == 1 and form["terms_version"] == "1.0"
    assert form["snapshot"]["learner"]["full_name"] == "Asha Kumar"
    assert form["snapshot"]["enrollment"]["final_fee_paise"] == 700000
    assert "terms_text" in form["snapshot"]
    assert form["signature"] is None

    # Regenerating while unsigned bumps the version.
    regenerated = client.post(f"/api/v1/enrollments/{enrollment['id']}/form",
                              headers=staff_headers)
    assert regenerated.json()["version"] == 2

    # Consent is mandatory.
    no_consent = client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": False, "signer_name": "Asha Kumar",
              "signature_data_url": SIGNATURE_DATA_URL},
        headers=staff_headers,
    )
    assert no_consent.status_code == 422

    signed = client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": True, "signer_name": "Asha Kumar",
              "signature_data_url": SIGNATURE_DATA_URL},
        headers=staff_headers,
    )
    assert signed.status_code == 201, signed.text
    signature = signed.json()
    assert signature["has_signature_image"] is True
    assert signature["document_version"] == "1.0"

    detail = client.get(f"/api/v1/enrollments/{enrollment['id']}",
                        headers=staff_headers).json()
    assert detail["terms_accepted"] is True
    # No verified documents yet -> pending_documents, not confirmed.
    assert detail["status"] == "pending_documents"
    assert detail["signature"]["signer_name"] == "Asha Kumar"

    # Signing twice and regenerating a signed form are both 409.
    assert client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": True, "signer_name": "Asha Kumar"}, headers=staff_headers,
    ).status_code == 409
    assert client.post(f"/api/v1/enrollments/{enrollment['id']}/form",
                       headers=staff_headers).status_code == 409


def test_sign_with_verified_documents_confirms(client, staff_headers, courses):
    learner = make_learner(client, staff_headers, date_of_birth="2000-01-01")
    for doc_type in ("government_id", "address_proof"):
        document = upload(client, staff_headers, learner["id"],
                          document_type=doc_type).json()
        client.patch(f"/api/v1/documents/{document['id']}",
                     json={"verification_status": "verified"}, headers=staff_headers)
    enrollment = make_enrollment(client, staff_headers, learner["id"],
                                 courses["car-learner"]["id"])
    client.post(f"/api/v1/enrollments/{enrollment['id']}/form", headers=staff_headers)
    signed = client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": True, "signer_name": "Asha Kumar"}, headers=staff_headers,
    )
    assert signed.status_code == 201
    assert signed.json()["has_signature_image"] is False
    detail = client.get(f"/api/v1/enrollments/{enrollment['id']}",
                        headers=staff_headers).json()
    assert detail["status"] == "confirmed"


def test_learner_can_sign_own_form_only(client, owner_headers, staff_headers, courses):
    learner = make_learner(client, staff_headers, date_of_birth="2000-01-01")
    other = make_learner(client, staff_headers, phone="9000000031", name="Other")
    enrollment = make_enrollment(client, staff_headers, learner["id"],
                                 courses["car-learner"]["id"])
    client.post(f"/api/v1/enrollments/{enrollment['id']}/form", headers=staff_headers)
    own_headers = make_learner_user(client, owner_headers, learner["id"],
                                    email="signer@example.com")
    other_headers = make_learner_user(client, owner_headers, other["id"],
                                      email="notsigner@example.com")
    assert client.get(f"/api/v1/enrollments/{enrollment['id']}/form",
                      headers=other_headers).status_code == 403
    assert client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": True, "signer_name": "Other"}, headers=other_headers,
    ).status_code == 403
    assert client.post(
        f"/api/v1/enrollments/{enrollment['id']}/sign",
        json={"consent": True, "signer_name": "Asha Kumar",
              "signature_data_url": SIGNATURE_DATA_URL},
        headers=own_headers,
    ).status_code == 201
