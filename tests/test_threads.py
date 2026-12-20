# ===============================
# tests/test_threads.py
# ===============================
# List, open (with property cards), rename and delete chats; users only see their own.
# ===============================

from langchain_core.messages import AIMessage

from tests.conftest import login, tool_call


def chat(client, headers, message, thread_id=None):
    """POST /chat with this message (and thread); returns the reply JSON."""
    body = {"message": message, **({"thread_id": thread_id} if thread_id else {})}
    return client.post("/chat", headers=headers, json=body).json()


def test_list_newest_first(make_client, fake_ml):
    """Test that chats are listed most recently used first, titled with their first message."""
    client = make_client([AIMessage("a"), AIMessage("b"), AIMessage("c")])
    h = login(client)
    first = chat(client, h, "2 BHK in Thane")["thread_id"]
    second = chat(client, h, "flats in Kharghar")["thread_id"]
    chat(client, h, "and cheaper?", first)  # using the first chat moves it to the top
    threads = client.get("/threads", headers=h).json()
    assert [t["id"] for t in threads] == [first, second]
    assert threads[0]["title"] == "2 BHK in Thane"


def test_open_thread_shows_messages_and_cards(make_client, fake_ml):
    """Test that opening a chat returns every user / assistant message, with the search cards on the answer that found them."""
    client = make_client([tool_call("search_properties", {"city": "thane"}), AIMessage("Found 42 flats."),
                          AIMessage("You're welcome!")])
    h = login(client)
    tid = chat(client, h, "flats in thane")["thread_id"]
    chat(client, h, "thanks", tid)

    messages = client.get(f"/threads/{tid}", headers=h).json()["messages"]
    assert [(m["role"], m["text"]) for m in messages] == [
        ("user", "flats in thane"), ("assistant", "Found 42 flats."),
        ("user", "thanks"), ("assistant", "You're welcome!"),
    ]
    assert len(messages[1]["properties"]) == 3 and messages[1]["filters"]["city"] == "thane"
    assert messages[3]["properties"] == []


def test_rename(make_client, fake_ml):
    """Test that renaming a chat changes its title in the list."""
    client = make_client([AIMessage("a")])
    h = login(client)
    tid = chat(client, h, "hi")["thread_id"]
    r = client.patch(f"/threads/{tid}", headers=h, json={"title": "Thane search"})
    assert r.json()["title"] == "Thane search"
    assert client.get("/threads", headers=h).json()[0]["title"] == "Thane search"


def test_delete_removes_chat_and_messages(make_client, fake_ml):
    """Test that deleting a chat removes it from the list, makes it 404 and deletes its messages from memory."""
    client = make_client([AIMessage("a")])
    h = login(client)
    tid = chat(client, h, "hi")["thread_id"]
    assert client.delete(f"/threads/{tid}", headers=h).status_code == 204
    assert client.get("/threads", headers=h).json() == []
    assert client.get(f"/threads/{tid}", headers=h).status_code == 404
    state = client.app.state.graph.get_state({"configurable": {"thread_id": tid}})
    assert state.values.get("messages", []) == []


def test_other_users_cannot_see_or_change(make_client, fake_ml):
    """Test that another user cannot list, open, rename or delete Asha's chat (404), and it stays for Asha."""
    client = make_client([AIMessage("a")])
    tid = chat(client, login(client), "my private search")["thread_id"]
    ravi = login(client, "ravi@example.com")
    assert client.get("/threads", headers=ravi).json() == []
    assert client.get(f"/threads/{tid}", headers=ravi).status_code == 404
    assert client.patch(f"/threads/{tid}", headers=ravi, json={"title": "x"}).status_code == 404
    assert client.delete(f"/threads/{tid}", headers=ravi).status_code == 404
    assert len(client.get("/threads", headers=login(client)).json()) == 1  # still there for Asha


def test_threads_need_login(make_client):
    """Test that GET /threads without login gives 401."""
    assert make_client().get("/threads").status_code == 401
